import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as fs from 'fs';
import * as path from 'path';
import { CaregiverDocument } from '../caregiver-profiles/entities/caregiver-document.entity';
import { CaregiverProfile } from '../caregiver-profiles/entities/caregiver-profile.entity';
import { User } from '../users/entities/user.entity';
import { JobOffer } from '../job-offers/entities/job-offer.entity';
import { VerifyDocumentDto } from './dtos/verify-document.dto';
import { UpdateUserStatusDto } from './dtos/update-user-status.dto';
import { UpdateUserRoleDto } from './dtos/update-user-role.dto';
import { BulkCreateUsersDto } from './dtos/bulk-create-users.dto';
import { BulkVerifyDocumentsDto } from './dtos/bulk-verify-documents.dto';
import { FilterAdminUsersDto } from './dtos/filter-admin-users.dto';
import { ReviewCaregiverVerificationDto } from './dtos/review-caregiver-verification.dto';
import { VerificationStatus } from '../common/enums/verification-status.enum';
import { CaregiverVerificationStatus } from '../common/enums/caregiver-verification-status.enum';
import { DocumentType } from '../common/enums/document-type.enum';
import { UserRole } from '../common/enums/user-role.enum';
import { JobOfferStatus } from '../common/enums/job-offer-status.enum';
import { DOCUMENT_UPLOAD_DIR } from '../caregivers/document-upload.config';
import { VERIFICATION_REJECTED_DEFAULT_MESSAGE } from '../common/constants/messages';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(CaregiverDocument)
    private readonly documentRepository: Repository<CaregiverDocument>,
    @InjectRepository(CaregiverProfile)
    private readonly profileRepository: Repository<CaregiverProfile>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(JobOffer)
    private readonly jobOfferRepository: Repository<JobOffer>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Retrieves all caregiver verification documents currently in PENDING review.
   * Includes applicant caregiver personal and location summary.
   *
   * @returns Array of pending document objects with caregiver metadata.
   */
  async getPendingDocuments() {
    const documents = await this.documentRepository.find({
      where: { verificationStatus: VerificationStatus.PENDING },
      relations: {
        caregiverProfile: {
          user: true,
        },
      },
      order: { createdAt: 'ASC' },
    });

    return documents.map((doc) => ({
      id: doc.id,
      caregiverProfileId: doc.caregiverProfileId,
      documentType: doc.documentType,
      fileUrl: doc.fileUrl,
      originalName: doc.originalName ?? path.basename(doc.fileUrl),
      mimeType: doc.mimeType ?? this.inferMimeType(doc.fileUrl),
      verificationStatus: doc.verificationStatus,
      adminNotes: doc.adminNotes,
      createdAt: doc.createdAt,
      caregiver: {
        id: doc.caregiverProfile?.user?.id,
        firstName: doc.caregiverProfile?.user?.firstName,
        lastName: doc.caregiverProfile?.user?.lastName,
        email: doc.caregiverProfile?.user?.email,
        city: doc.caregiverProfile?.city,
      },
    }));
  }

  /**
   * Lists caregiver verification requests grouped by caregiver profile,
   * including caregiver info, verification status/message, and uploaded documents metadata.
   */
  async getVerifications(status?: CaregiverVerificationStatus | 'ALL') {
    const profiles = await this.profileRepository.find({
      relations: {
        user: true,
        documents: true,
      },
      order: { updatedAt: 'DESC' },
    });

    const formatted = profiles
      .map((profile) => this.formatVerificationRequest(profile))
      .filter((item) => {
        const hasActivity =
          item.documents.length > 0 ||
          item.verificationStatus !== CaregiverVerificationStatus.UNVERIFIED;

        if (!status || status === 'ALL') {
          return hasActivity;
        }
        return item.verificationStatus === status;
      });

    const priority: Record<CaregiverVerificationStatus, number> = {
      [CaregiverVerificationStatus.PENDING]: 0,
      [CaregiverVerificationStatus.REJECTED]: 1,
      [CaregiverVerificationStatus.APPROVED]: 2,
      [CaregiverVerificationStatus.UNVERIFIED]: 3,
    };

    formatted.sort(
      (a, b) => priority[a.verificationStatus] - priority[b.verificationStatus],
    );

    return formatted;
  }

  /**
   * Allows ("Permitir" -> APPROVED) or denies ("No permitir" -> REJECTED)
   * a caregiver's verification request at the profile level.
   */
  async reviewCaregiverVerification(
    profileId: string,
    dto: ReviewCaregiverVerificationDto,
  ) {
    const profile = await this.profileRepository.findOne({
      where: [{ id: profileId }, { userId: profileId }],
      relations: {
        user: true,
        documents: true,
      },
    });

    if (!profile) {
      throw new NotFoundException(
        `Caregiver profile with ID "${profileId}" was not found`,
      );
    }

    const docs = profile.documents || [];
    const trimmedNotes = dto.adminNotes?.trim();

    if (dto.status === VerificationStatus.APPROVED) {
      if (docs.length === 0) {
        throw new BadRequestException(
          'El cuidador no tiene documentos cargados para aprobar.',
        );
      }

      for (const doc of docs) {
        doc.verificationStatus = VerificationStatus.APPROVED;
        doc.adminNotes = trimmedNotes || null;
      }
      await this.documentRepository.save(docs);

      profile.isDocumentVerified = true;
      profile.verificationStatus = CaregiverVerificationStatus.APPROVED;
      profile.verificationMessage = null;
      await this.profileRepository.update(profile.id, {
        isDocumentVerified: true,
        verificationStatus: CaregiverVerificationStatus.APPROVED,
        verificationMessage: null,
      });
      return this.formatVerificationRequest(profile);
    }

    const rejectionMessage = trimmedNotes
      ? `${VERIFICATION_REJECTED_DEFAULT_MESSAGE} Motivo: ${trimmedNotes}`
      : VERIFICATION_REJECTED_DEFAULT_MESSAGE;

    const docsToReject = docs.some(
      (d) => d.verificationStatus === VerificationStatus.PENDING,
    )
      ? docs.filter((d) => d.verificationStatus === VerificationStatus.PENDING)
      : docs;

    for (const doc of docsToReject) {
      doc.verificationStatus = VerificationStatus.REJECTED;
      doc.adminNotes = trimmedNotes || VERIFICATION_REJECTED_DEFAULT_MESSAGE;
    }
    if (docsToReject.length > 0) {
      await this.documentRepository.save(docsToReject);
    }

    profile.isDocumentVerified = false;
    profile.verificationStatus = CaregiverVerificationStatus.REJECTED;
    profile.verificationMessage = rejectionMessage;
    await this.profileRepository.update(profile.id, {
      isDocumentVerified: false,
      verificationStatus: CaregiverVerificationStatus.REJECTED,
      verificationMessage: rejectionMessage,
    });
    return this.formatVerificationRequest(profile);
  }

  /**
   * Resolves and validates a caregiver document path on disk for authenticated admin download.
   */
  async getDocumentForDownload(documentId: string): Promise<{
    filePath: string;
    contentType: string;
    filename: string;
  }> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
    });

    if (!document) {
      throw new NotFoundException(
        `Caregiver document with ID "${documentId}" was not found`,
      );
    }

    const uploadsRoot = path.resolve(DOCUMENT_UPLOAD_DIR);
    const safeFileName = path.basename((document.fileUrl || '').trim());

    if (!safeFileName || safeFileName === '.' || safeFileName === '..') {
      throw new NotFoundException(
        'El archivo del documento no se encuentra disponible.',
      );
    }

    const resolvedPath = path.resolve(uploadsRoot, safeFileName);
    if (!resolvedPath.startsWith(uploadsRoot + path.sep)) {
      throw new ForbiddenException('Ruta de archivo inválida.');
    }

    if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
      throw new NotFoundException(
        'El archivo del documento no se encuentra en el servidor.',
      );
    }

    const contentType = document.mimeType || this.inferMimeType(safeFileName);
    const rawName = document.originalName || safeFileName;
    const filename = this.sanitizeHeaderFilename(rawName);

    return {
      filePath: resolvedPath,
      contentType,
      filename,
    };
  }

  /**
   * Lists platform users (caregivers, clients, admins) with filtering and pagination.
   */
  async getUsers(dto: FilterAdminUsersDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const skip = (page - 1) * limit;

    const query = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.caregiverProfile', 'caregiverProfile');

    if (dto.role) {
      query.andWhere('user.role = :role', { role: dto.role });
    }

    if (typeof dto.isActive === 'boolean') {
      query.andWhere('user.isActive = :isActive', { isActive: dto.isActive });
    }

    if (dto.search && dto.search.trim().length > 0) {
      const search = `%${dto.search.trim()}%`;
      query.andWhere(
        '(user.firstName ILIKE :search OR user.lastName ILIKE :search OR user.email ILIKE :search)',
        { search },
      );
    }

    query.orderBy('user.createdAt', 'DESC').skip(skip).take(limit);

    const [users, totalItems] = await query.getManyAndCount();
    const totalPages = Math.ceil(totalItems / limit) || 1;

    const data = users.map((u) => ({
      id: u.id,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      phone: u.phone,
      role: u.role,
      isActive: u.isActive,
      suspensionReason: u.suspensionReason,
      isTwoFactorEnabled: u.isTwoFactorEnabled,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      caregiverProfile: u.caregiverProfile
        ? {
            id: u.caregiverProfile.id,
            city: u.caregiverProfile.city,
            isDocumentVerified: u.caregiverProfile.isDocumentVerified,
            verificationStatus: u.caregiverProfile.isDocumentVerified
              ? CaregiverVerificationStatus.APPROVED
              : u.caregiverProfile.verificationStatus,
            isPublic: u.caregiverProfile.isPublic,
          }
        : null,
    }));

    return {
      data,
      meta: {
        totalItems,
        itemCount: data.length,
        itemsPerPage: limit,
        totalPages,
        currentPage: page,
      },
    };
  }

  /**
   * Audits and updates the verification status of a caregiver document (APPROVED or REJECTED).
   * Mandates adminNotes when rejecting.
   * Automatically grants the verified trust badge (`isDocumentVerified: true`) to the caregiver profile
   * once both an ID_CARD and a CRIMINAL_RECORD document have been approved.
   *
   * @param documentId - UUID of the target CaregiverDocument (or fallback Postman variable).
   * @param dto - Status decision and mandatory reviewer notes on rejection.
   * @returns Updated CaregiverDocument entity.
   * @throws NotFoundException If the document does not exist.
   * @throws BadRequestException If rejection is requested without adminNotes.
   */
  async verifyDocument(documentId: string, dto: VerifyDocumentDto) {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
      relations: { caregiverProfile: true },
    });

    if (!document) {
      throw new NotFoundException(
        `Caregiver document with ID "${documentId}" was not found`,
      );
    }

    if (
      dto.status === VerificationStatus.REJECTED &&
      (!dto.adminNotes || dto.adminNotes.trim().length === 0)
    ) {
      throw new BadRequestException('adminNotes is required when rejecting a document');
    }

    document.verificationStatus = dto.status;
    document.adminNotes = dto.adminNotes ?? null;

    const savedDoc = await this.documentRepository.save(document);

    // RF07.1.3: Automated trust badge assignment & revocation
    const allDocs = (await this.documentRepository.find({
      where: { caregiverProfileId: document.caregiverProfileId },
    })) || [];

    const hasApprovedIdCard = allDocs.some(
      (d) =>
        d.documentType === DocumentType.ID_CARD &&
        d.verificationStatus === VerificationStatus.APPROVED,
    );

    const hasApprovedCriminalRecord = allDocs.some(
      (d) =>
        d.documentType === DocumentType.CRIMINAL_RECORD &&
        d.verificationStatus === VerificationStatus.APPROVED,
    );

    const isVerified = hasApprovedIdCard && hasApprovedCriminalRecord;

    let profileVerificationStatus = CaregiverVerificationStatus.UNVERIFIED;
    let profileVerificationMessage: string | null = null;

    if (isVerified) {
      profileVerificationStatus = CaregiverVerificationStatus.APPROVED;
      profileVerificationMessage = null;
    } else if (dto.status === VerificationStatus.REJECTED) {
      profileVerificationStatus = CaregiverVerificationStatus.REJECTED;
      const notes = dto.adminNotes?.trim();
      profileVerificationMessage = notes
        ? `${VERIFICATION_REJECTED_DEFAULT_MESSAGE} Motivo: ${notes}`
        : VERIFICATION_REJECTED_DEFAULT_MESSAGE;
    } else if (
      allDocs.some((d) => d.verificationStatus === VerificationStatus.PENDING)
    ) {
      profileVerificationStatus = CaregiverVerificationStatus.PENDING;
    }

    await this.profileRepository.update(document.caregiverProfileId, {
      isDocumentVerified: isVerified,
      verificationStatus: profileVerificationStatus,
      verificationMessage: profileVerificationMessage,
    });

    return savedDoc;
  }

  /**
   * Updates user account status (active/suspended).
   * Rejects attempts to suspend ADMIN accounts.
   * Mandates suspensionReason when deactivating.
   * Triggers cascade ripple effects:
   * - CAREGIVER: sets profile `isPublic: false` to immediately remove from search results.
   * - CLIENT: automatically transitions all OPEN job offers to CANCELLED.
   * Restores caregiver visibility when reactivated.
   *
   * @param userId - UUID of the target user.
   * @param dto - Desired activation status and mandatory suspension reason.
   * @returns Updated User entity.
   * @throws NotFoundException If the user does not exist.
   * @throws ForbiddenException If attempting to suspend an administrator.
   * @throws BadRequestException If deactivating without a suspension reason.
   */
  async updateUserStatus(
    userId: string,
    dto: UpdateUserStatusDto,
    currentAdminId?: string,
  ) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`User with ID "${userId}" was not found`);
    }

    if (dto.isActive === false) {
      if (currentAdminId && user.id === currentAdminId) {
        throw new ForbiddenException(
          'No puedes vetar tu propia cuenta de administrador.',
        );
      }

      if (user.role === UserRole.ADMIN) {
        throw new ForbiddenException('Administrator accounts cannot be suspended');
      }

      if (!dto.suspensionReason || dto.suspensionReason.trim().length === 0) {
        throw new BadRequestException(
          'suspensionReason is required when deactivating a user',
        );
      }

      user.isActive = false;
      user.suspensionReason = dto.suspensionReason;

      // RF07.2.2: Caregiver ripple effect -> hide profile from search
      if (user.role === UserRole.CAREGIVER) {
        await this.profileRepository.update(
          { userId: user.id },
          { isPublic: false },
        );
      }

      // RF07.2.2: Client ripple effect -> cancel all OPEN job offers
      if (user.role === UserRole.CLIENT) {
        await this.jobOfferRepository.update(
          { clientId: user.id, status: JobOfferStatus.OPEN },
          { status: JobOfferStatus.CANCELLED },
        );
      }
    } else {
      user.isActive = true;
      user.suspensionReason = null;

      // Reverse the suspension ripple effect so the caregiver is searchable again
      if (user.role === UserRole.CAREGIVER) {
        await this.profileRepository.update(
          { userId: user.id },
          { isPublic: true },
        );
      }
    }

    return this.userRepository.save(user);
  }

  /**
   * Assigns or updates a user's system role (administrative RBAC control).
   * Safeguards against demoting the last remaining active administrator.
   * If promoting to CAREGIVER, ensures an associated CaregiverProfile exists.
   *
   * @param userId - UUID of the target user.
   * @param dto - Target role to assign.
   * @returns Updated sanitized user entity.
   * @throws NotFoundException If the user does not exist.
   * @throws BadRequestException If attempting to demote the sole remaining active administrator.
   */
  async updateUserRole(
    userId: string,
    dto: UpdateUserRoleDto,
  ): Promise<Omit<User, 'password'>> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`User with ID "${userId}" was not found`);
    }

    if (user.role === UserRole.ADMIN && dto.role !== UserRole.ADMIN) {
      const activeAdminCount = await this.userRepository.count({
        where: { role: UserRole.ADMIN, isActive: true },
      });
      if (activeAdminCount <= 1) {
        throw new BadRequestException(
          'Cannot demote the last remaining active administrator',
        );
      }
    }

    if (dto.role === UserRole.CAREGIVER) {
      const existingProfile = await this.profileRepository.findOne({
        where: { userId: user.id },
      });
      if (!existingProfile) {
        const newProfile = this.profileRepository.create({
          userId: user.id,
        });
        await this.profileRepository.save(newProfile);
      }
    }

    user.role = dto.role;
    const savedUser = await this.userRepository.save(user);

    const {
      password: _password,
      resetPasswordToken: _resetPasswordToken,
      resetPasswordExpires: _resetPasswordExpires,
      ...sanitized
    } = savedUser;

    return sanitized as Omit<User, 'password'>;
  }

  /**
   * Creates multiple user accounts with any role in an administrative batch.
   * Runs within an atomic database transaction.
   * Automatically initializes associated CaregiverProfile records for CAREGIVER users.
   *
   * @param bulkDto - Batch payload containing array of user creations.
   * @returns Total count and list of sanitized user entities.
   * @throws BadRequestException If duplicate emails exist within the batch payload.
   * @throws ConflictException If any email is already registered in the system.
   */
  async bulkCreateUsers(
    bulkDto: BulkCreateUsersDto,
  ): Promise<{ count: number; users: Omit<User, 'password'>[] }> {
    const emails = bulkDto.users.map((u) => u.email.toLowerCase());
    const uniqueEmails = new Set(emails);
    if (uniqueEmails.size !== emails.length) {
      throw new BadRequestException('Duplicate emails found within the creation payload');
    }

    for (const dto of bulkDto.users) {
      const existingUser = await this.userRepository.findOne({
        where: { email: dto.email },
      });
      if (existingUser) {
        throw new ConflictException(`Email "${dto.email}" is already registered`);
      }
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const createdUsers: User[] = [];

      for (const dto of bulkDto.users) {
        const hashedPassword = await bcrypt.hash(dto.password, 10);
        const user = queryRunner.manager.create(User, {
          email: dto.email,
          password: hashedPassword,
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone,
          role: dto.role,
          isActive: true,
        });

        const savedUser = await queryRunner.manager.save(user);

        if (dto.role === UserRole.CAREGIVER) {
          const caregiverProfile = queryRunner.manager.create(CaregiverProfile, {
            userId: savedUser.id,
          });
          await queryRunner.manager.save(caregiverProfile);
        }

        createdUsers.push(savedUser);
      }

      await queryRunner.commitTransaction();

      return {
        count: createdUsers.length,
        users: createdUsers.map((u) => {
          const { password: _password, ...sanitized } = u;
          return sanitized;
        }),
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Audits and verifies multiple caregiver documents in a single administrative request.
   * Validates mandatory adminNotes for any rejected documents prior to execution.
   *
   * @param bulkDto - Batch payload with document IDs and verification decisions.
   * @returns Count and array of verified CaregiverDocument entities.
   * @throws BadRequestException If any rejected item is missing adminNotes.
   */
  async bulkVerifyDocuments(bulkDto: BulkVerifyDocumentsDto) {
    for (const item of bulkDto.items) {
      if (
        item.status === VerificationStatus.REJECTED &&
        (!item.adminNotes || item.adminNotes.trim().length === 0)
      ) {
        throw new BadRequestException(
          `adminNotes is required when rejecting document "${item.id}"`,
        );
      }
    }

    const results = [];
    for (const item of bulkDto.items) {
      const verified = await this.verifyDocument(item.id, {
        status: item.status,
        adminNotes: item.adminNotes,
      });
      results.push(verified);
    }

    return {
      count: results.length,
      documents: results,
    };
  }

  private formatVerificationRequest(profile: CaregiverProfile) {
    const docs = profile.documents || [];
    let effectiveStatus = profile.verificationStatus ?? CaregiverVerificationStatus.UNVERIFIED;
    if (profile.isDocumentVerified) {
      effectiveStatus = CaregiverVerificationStatus.APPROVED;
    } else if (
      effectiveStatus === CaregiverVerificationStatus.UNVERIFIED &&
      docs.some((d) => d.verificationStatus === VerificationStatus.PENDING)
    ) {
      effectiveStatus = CaregiverVerificationStatus.PENDING;
    }

    return {
      caregiverProfileId: profile.id,
      userId: profile.userId,
      isDocumentVerified: profile.isDocumentVerified,
      verificationStatus: effectiveStatus,
      verificationMessage: profile.verificationMessage ?? null,
      caregiver: {
        id: profile.user?.id,
        firstName: profile.user?.firstName,
        lastName: profile.user?.lastName,
        email: profile.user?.email,
        phone: profile.user?.phone,
        city: profile.city,
        isActive: profile.user?.isActive,
      },
      documents: docs.map((doc) => ({
        id: doc.id,
        documentType: doc.documentType,
        fileUrl: doc.fileUrl,
        originalName: doc.originalName ?? path.basename(doc.fileUrl),
        mimeType: doc.mimeType ?? this.inferMimeType(doc.fileUrl),
        verificationStatus: doc.verificationStatus,
        adminNotes: doc.adminNotes,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      })),
    };
  }

  private inferMimeType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    if (ext === '.pdf') return 'application/pdf';
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.png') return 'image/png';
    return 'application/octet-stream';
  }

  private sanitizeHeaderFilename(filename: string): string {
    const cleaned = path.basename(filename).replace(/[\r\n"\\/]/g, '_').trim();
    return cleaned || 'documento';
  }
}
