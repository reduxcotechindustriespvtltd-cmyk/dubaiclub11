import { PrismaClient } from '@prisma/client';
import { AuditService } from '../src/admin/audit.service';
import { CatalogueAdminService } from '../src/admin/catalogue-admin.service';
import { CatalogueService } from '../src/content/catalogue.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { passthroughCache, testPrisma } from './helpers/db';

describe('catalogue', () => {
  let prisma: PrismaClient;
  let admin: CatalogueAdminService;
  let publicApi: CatalogueService;

  const context = { adminId: null as string | null, ip: '127.0.0.1' };

  beforeAll(() => {
    prisma = testPrisma();
    const service = prisma as unknown as PrismaService;
    admin = new CatalogueAdminService(service, new AuditService(service));
    publicApi = new CatalogueService(service, passthroughCache());
  });

  beforeEach(async () => {
    await prisma.gameCatalogEntry.deleteMany({ where: { slug: { startsWith: 'spec-' } } });
    await prisma.gameVendor.deleteMany({ where: { code: { startsWith: 'SPEC' } } });
  });

  afterAll(async () => {
    await prisma.gameCatalogEntry.deleteMany({ where: { slug: { startsWith: 'spec-' } } });
    await prisma.gameVendor.deleteMany({ where: { code: { startsWith: 'SPEC' } } });
    await prisma.$disconnect();
  });

  it('lists a game the admin adds, in the section they chose', async () => {
    await admin.upsertVendor(
      { code: 'SPECVENDOR', name: 'Spec Vendor', section: 'slot' },
      context,
    );
    await admin.upsertGame(
      {
        slug: 'spec-game',
        name: 'Spec Game',
        category: 'slot',
        section: 'slot',
        vendorCode: 'SPECVENDOR',
        gameCode: 'SG-1',
        publishedRtp: 96.5,
      },
      context,
    );

    const catalogue = await publicApi.catalogue();
    const game = catalogue.games.find((entry) => entry.slug === 'spec-game');

    expect(game).toMatchObject({
      name: 'Spec Game',
      vendorCode: 'SPECVENDOR',
      section: 'slot',
      gameCode: 'SG-1',
      winOdds: 96.5,
      isMaintain: false,
    });
    expect(catalogue.sections.slot?.map((entry) => entry.slug)).toContain('spec-game');
  });

  it('hides a game once the admin unlists it', async () => {
    await admin.upsertGame(
      { slug: 'spec-hidden', name: 'Hidden', category: 'slot', enabled: false },
      context,
    );

    const catalogue = await publicApi.catalogue();
    expect(catalogue.games.map((entry) => entry.slug)).not.toContain('spec-hidden');
  });

  it('marks every game of a vendor in maintenance', async () => {
    await admin.upsertVendor(
      { code: 'SPECDOWN', name: 'Down', section: 'slot', maintenance: true },
      context,
    );
    await admin.upsertGame(
      { slug: 'spec-down', name: 'Down Game', category: 'slot', vendorCode: 'SPECDOWN' },
      context,
    );

    const catalogue = await publicApi.catalogue();
    expect(catalogue.games.find((entry) => entry.slug === 'spec-down')?.isMaintain).toBe(true);
  });

  it('refuses a hand-typed return for a game the server runs', async () => {
    await expect(
      admin.upsertGame(
        { slug: 'dice', name: 'Dice', category: 'originals', publishedRtp: 150 },
        context,
      ),
    ).rejects.toThrow(/comes from its maths/);
  });

  it('reports our own games at the return their maths pays, whatever the row says', async () => {
    // Written straight to the table, bypassing the service that refuses it: even a stored
    // figure must not be what the API reports for a game the server runs itself.
    for (const slug of ['dice', 'colour-1m']) {
      await prisma.gameCatalogEntry.upsert({
        where: { slug },
        update: { publishedRtp: 50 },
        create: {
          slug,
          name: slug,
          category: slug === 'dice' ? 'originals' : 'colour',
          publishedRtp: 50,
        },
      });
    }

    const catalogue = await publicApi.catalogue();
    const dice = catalogue.games.find((entry) => entry.slug === 'dice');
    const colour = catalogue.games.find((entry) => entry.slug === 'colour-1m');

    expect(dice?.winOdds).toBe(99);
    // Colour's return depends on which bet is placed, so one figure would be a wrong one.
    expect(colour?.winOdds).toBeNull();
  });

  it('will not delete a game the server runs', async () => {
    await prisma.gameCatalogEntry.upsert({
      where: { slug: 'dice' },
      update: {},
      create: { slug: 'dice', name: 'Dice', category: 'originals' },
    });

    await expect(admin.deleteGame('dice', context)).rejects.toThrow(/Disable it/);
  });

  it('writes every change to the audit log', async () => {
    const before = await prisma.auditLog.count({ where: { entityType: 'GameCatalogEntry' } });
    await admin.upsertGame({ slug: 'spec-audit', name: 'Audited', category: 'slot' }, context);
    const after = await prisma.auditLog.count({ where: { entityType: 'GameCatalogEntry' } });

    expect(after).toBe(before + 1);
  });
});
