import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CaregiverDocument } from '../caregiver-profiles/entities/caregiver-document.entity';
import { CaregiverProfile } from '../caregiver-profiles/entities/caregiver-profile.entity';
import { User } from '../users/entities/user.entity';
import { JobOffer } from '../job-offers/entities/job-offer.entity';
import { SeedExecution } from './entities/seed-execution.entity';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { AdminSeedService } from './admin-seed.service';
import { SeedController } from './seed.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CaregiverDocument,
      CaregiverProfile,
      User,
      JobOffer,
      SeedExecution,
    ]),
  ],
  controllers: [AdminController, SeedController],
  providers: [AdminService, AdminSeedService],
  exports: [AdminService, AdminSeedService],
})
export class AdminModule {}
