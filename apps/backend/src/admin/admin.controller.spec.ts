import { StreamableFile } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import * as fs from 'fs';
import * as path from 'path';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { VerificationStatus } from '../common/enums/verification-status.enum';
import { User } from '../users/entities/user.entity';

describe('AdminController', () => {
  let controller: AdminController;
  let service: Record<
    | 'getPendingDocuments'
    | 'getVerifications'
    | 'reviewCaregiverVerification'
    | 'getDocumentForDownload'
    | 'getUsers'
    | 'verifyDocument'
    | 'bulkVerifyDocuments'
    | 'bulkCreateUsers'
    | 'updateUserStatus'
    | 'updateUserRole',
    jest.Mock
  >;

  let seedService: { seedDatabase: jest.Mock };

  beforeEach(() => {
    service = {
      getPendingDocuments: jest.fn(),
      getVerifications: jest.fn(),
      reviewCaregiverVerification: jest.fn(),
      getDocumentForDownload: jest.fn(),
      getUsers: jest.fn(),
      verifyDocument: jest.fn(),
      bulkVerifyDocuments: jest.fn(),
      bulkCreateUsers: jest.fn(),
      updateUserStatus: jest.fn(),
      updateUserRole: jest.fn(),
    };
    seedService = {
      seedDatabase: jest.fn().mockResolvedValue({ message: 'seeded', counts: {} }),
    };
    controller = new AdminController(service as unknown as AdminService, seedService as any);
  });

  it('getPendingDocuments should delegate', async () => {
    service.getPendingDocuments.mockResolvedValue([{ id: 'd1' }]);
    await expect(controller.getPendingDocuments()).resolves.toEqual([{ id: 'd1' }]);
  });

  it('verifyDocument should pass id and DTO', async () => {
    const dto = { status: VerificationStatus.APPROVED };
    await controller.verifyDocument('doc-1', dto);
    expect(service.verifyDocument).toHaveBeenCalledWith('doc-1', dto);
  });

  it('bulkVerifyDocuments should delegate DTO to service', async () => {
    const dto = { items: [{ id: 'doc-1', status: VerificationStatus.APPROVED }] };
    service.bulkVerifyDocuments.mockResolvedValue({ count: 1, results: [] });
    await expect(controller.bulkVerifyDocuments(dto)).resolves.toEqual({ count: 1, results: [] });
    expect(service.bulkVerifyDocuments).toHaveBeenCalledWith(dto);
  });

  it('bulkCreateUsers should delegate DTO to service', async () => {
    const dto = { users: [] };
    service.bulkCreateUsers.mockResolvedValue({ count: 0, users: [] });
    await expect(controller.bulkCreateUsers(dto)).resolves.toEqual({ count: 0, users: [] });
    expect(service.bulkCreateUsers).toHaveBeenCalledWith(dto);
  });

  it('updateUserStatus should pass id, DTO, and current admin id', async () => {
    const dto = { isActive: false, suspensionReason: 'abuse' };
    const admin = { id: 'admin-1' } as User;
    await controller.updateUserStatus('u-1', dto, admin);
    expect(service.updateUserStatus).toHaveBeenCalledWith('u-1', dto, 'admin-1');
  });

  it('getUsers should delegate query filters to service', async () => {
    const query = { role: UserRole.CLIENT, page: 1, limit: 50 };
    service.getUsers.mockResolvedValue({ data: [], meta: { totalItems: 0 } });
    await expect(controller.getUsers(query)).resolves.toEqual({
      data: [],
      meta: { totalItems: 0 },
    });
    expect(service.getUsers).toHaveBeenCalledWith(query);
  });

  it('getVerifications should delegate status filter to service', async () => {
    service.getVerifications.mockResolvedValue([]);
    await expect(controller.getVerifications({ status: 'ALL' })).resolves.toEqual([]);
    expect(service.getVerifications).toHaveBeenCalledWith('ALL');
  });

  it('reviewCaregiverVerification should pass caregiverProfileId and DTO', async () => {
    const dto = { status: VerificationStatus.APPROVED as const };
    service.reviewCaregiverVerification.mockResolvedValue({ isDocumentVerified: true });
    await expect(controller.reviewCaregiverVerification('profile-1', dto)).resolves.toEqual({
      isDocumentVerified: true,
    });
    expect(service.reviewCaregiverVerification).toHaveBeenCalledWith('profile-1', dto);
  });

  it('downloadDocument should set Content-Type & Content-Disposition headers and return StreamableFile', async () => {
    const dir = path.resolve('./uploads/documents');
    fs.mkdirSync(dir, { recursive: true });
    const tmpFile = path.join(dir, `ctrl-test-${Date.now()}.pdf`);
    fs.writeFileSync(tmpFile, '%PDF-1.4\n%%EOF');

    try {
      service.getDocumentForDownload.mockResolvedValue({
        filePath: tmpFile,
        contentType: 'application/pdf',
        filename: 'cedula.pdf',
      });
      const res = { set: jest.fn() };
      const result = await controller.downloadDocument('doc-1', res as never);
      expect(res.set).toHaveBeenCalledWith({
        'Content-Type': 'application/pdf',
        'Content-Disposition':
          'attachment; filename="cedula.pdf"; filename*=UTF-8\'\'cedula.pdf',
      });
      expect(result).toBeInstanceOf(StreamableFile);
      const stream = result.getStream();
      await new Promise<void>((resolve) => {
        stream.on('close', () => resolve());
        stream.destroy();
      });
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  it('updateUserRole should pass id and DTO', async () => {
    const dto = { role: UserRole.CAREGIVER };
    await controller.updateUserRole('u-1', dto);
    expect(service.updateUserRole).toHaveBeenCalledWith('u-1', dto);
  });

  it('seed should delegate to seedService', async () => {
    await expect(controller.seed()).resolves.toEqual({ message: 'seeded', counts: {} });
    expect(seedService.seedDatabase).toHaveBeenCalled();
  });

  it('should be ADMIN-only at class level (RF07)', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AdminController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, AdminController)).toEqual([UserRole.ADMIN]);
  });
});
