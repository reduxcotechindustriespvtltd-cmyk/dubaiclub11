import { Module } from '@nestjs/common';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { CatalogueService } from './catalogue.service';
import { EconomyModule } from '../common/economy.module';

@Module({
  imports: [EconomyModule],
  controllers: [ContentController],
  providers: [ContentService, CatalogueService],
  exports: [ContentService, CatalogueService],
})
export class ContentModule {}
