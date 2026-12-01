import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  AdminSeedService,
  INITIAL_SEED_KEY,
  PublicSeedResponse,
  SeedStatusResponse,
} from './admin-seed.service';

/**
 * Public, unauthenticated database seeding controller.
 * Opening GET /api/v1/seed in a browser verifies first whether the Neon/PostgreSQL
 * database has already been seeded; if not, it populates all initial records once.
 */
@ApiTags('Seed')
@Controller('seed')
export class SeedController {
  constructor(private readonly adminSeedService: AdminSeedService) {}

  /**
   * Checks whether the initial dataset seed has already run.
   * If it has not run yet, populates the database and records the execution.
   * Accessible publicly without login or ADMIN role.
   */
  @Get()
  @ApiOperation({
    summary:
      'Verify and seed database on first open (public, idempotent, no auth required)',
  })
  @ApiResponse({
    status: 200,
    description:
      'Returns whether the seed executed now or was already executed previously, along with entity counts.',
    schema: {
      example: {
        alreadyExecuted: false,
        executed: true,
        seedKey: INITIAL_SEED_KEY,
        executedAt: '2026-12-01T22:30:00.000Z',
        message: 'Database seeded successfully on first execution.',
        counts: {
          users: 5,
          caregivers: 2,
          clients: 2,
          jobOffers: 2,
          applications: 2,
          contactRequests: 2,
          reviews: 1,
        },
      },
    },
  })
  async runPublicSeed(): Promise<PublicSeedResponse> {
    return this.adminSeedService.seedIfNotExecuted();
  }

  /**
   * Read-only endpoint that reports whether the initial database seed has already executed.
   */
  @Get('status')
  @ApiOperation({
    summary:
      'Check if the initial database seed has already been executed (read-only, public)',
  })
  @ApiResponse({
    status: 200,
    description: 'Current seed execution status and live database counts.',
    schema: {
      example: {
        alreadyExecuted: true,
        seedKey: INITIAL_SEED_KEY,
        executedAt: '2026-12-01T22:30:00.000Z',
        counts: {
          users: 5,
          caregivers: 2,
          clients: 2,
          jobOffers: 2,
          applications: 2,
          contactRequests: 2,
          reviews: 1,
        },
      },
    },
  })
  async getSeedStatus(): Promise<SeedStatusResponse> {
    return this.adminSeedService.getSeedStatus();
  }
}
