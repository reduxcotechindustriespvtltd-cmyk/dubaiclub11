import { Module } from '@nestjs/common';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { CatalogueService } from './catalogue.service';
import { EconomyModule } from '../common/economy.module';
import { WheelModule } from '../wheel/wheel.module';

@Module({
  imports: [EconomyModule, WheelModule],
  controllers: [ContentController],
  providers: [ContentService, CatalogueService],
  exports: [ContentService, CatalogueService],
})
export class ContentModule {}
