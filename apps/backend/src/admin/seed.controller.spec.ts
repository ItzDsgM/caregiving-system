import { GUARDS_METADATA } from '@nestjs/common/constants';
import { SeedController } from './seed.controller';
import { AdminSeedService, INITIAL_SEED_KEY } from './admin-seed.service';
import { ROLES_KEY } from '../common/decorators/roles.decorator';

describe('SeedController', () => {
  let controller: SeedController;
  let seedService: {
    seedIfNotExecuted: jest.Mock;
    getSeedStatus: jest.Mock;
  };

  beforeEach(() => {
    seedService = {
      seedIfNotExecuted: jest.fn(),
      getSeedStatus: jest.fn(),
    };
    controller = new SeedController(seedService as unknown as AdminSeedService);
  });

  it('should be publicly accessible without auth or role guards', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, SeedController)).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, SeedController)).toBeUndefined();
    expect(
      Reflect.getMetadata(GUARDS_METADATA, SeedController.prototype.runPublicSeed),
    ).toBeUndefined();
    expect(
      Reflect.getMetadata(GUARDS_METADATA, SeedController.prototype.getSeedStatus),
    ).toBeUndefined();
  });

  it('runPublicSeed should delegate to adminSeedService.seedIfNotExecuted', async () => {
    const mockResponse = {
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
    };
    seedService.seedIfNotExecuted.mockResolvedValue(mockResponse);

    await expect(controller.runPublicSeed()).resolves.toEqual(mockResponse);
    expect(seedService.seedIfNotExecuted).toHaveBeenCalledTimes(1);
  });

  it('getSeedStatus should delegate to adminSeedService.getSeedStatus', async () => {
    const mockStatus = {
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
    };
    seedService.getSeedStatus.mockResolvedValue(mockStatus);

    await expect(controller.getSeedStatus()).resolves.toEqual(mockStatus);
    expect(seedService.getSeedStatus).toHaveBeenCalledTimes(1);
  });
});
