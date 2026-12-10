import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { DataSource, IsNull, MoreThan, Repository } from 'typeorm';
import { AuditService } from 'src/audit/audit.service';
import { AuditActions } from 'src/audit/audit.types';
import { PasswordResetToken } from 'src/db/entities/PasswordResetToken';
import { User, UserRole } from 'src/db/entities/User';
import { hashPassword, verifyPassword } from 'src/helpers/authHelper';
import { MailService } from 'src/mail/mail.service';
import { buildPasswordResetMail } from 'src/mail/order-mail.templates';
import { UserInRequest } from 'src/types/express/custom';
import { UserService } from 'src/user/user.service';
import { ChangePasswordDto } from './dto/ChangePasswordDto';
import { LoginDto } from './dto/LoginDto';
import { ResetPasswordDto } from './dto/ResetPasswordDto';
import { UpdateProfileDto } from './dto/UpdateProfileDto';

const RESET_TTL_MS = 60 * 60 * 1000; // 1 час

@Injectable()
export class AuthService {
	constructor(
		private readonly userService: UserService,
		private readonly jwtService: JwtService,
		private readonly mailService: MailService,
		@InjectRepository(PasswordResetToken)
		private readonly resetTokenRepository: Repository<PasswordResetToken>,
		@InjectRepository(User)
		private readonly usersRepository: Repository<User>,
		private readonly dataSource: DataSource,
		private readonly audit: AuditService
	) {}

	async signIn(loginDto: LoginDto) {
		const user = await this.userService.findOneByMailAndPass(
			loginDto.mail,
			loginDto.password
		);
		if (!user) {
			throw new UnauthorizedException('Неправильный логин или пароль');
		}

		await this.attachGuestOrders(user);
		const { access_token } = await this.generateAccess(user);
		return {
			user,
			access_token
		};
	}

	async generateAccess(user: User): Promise<{ access_token: string }> {
		const payload: UserInRequest & { tokenVersion: number } = {
			id: user.id,
			mail: user.mail,
			fio: user.fio,
			tel: user.tel ?? null,
			tokenVersion: user.tokenVersion ?? 0
		};
		return {
			access_token: await this.jwtService.signAsync(payload)
		};
	}

	isUserAdmin(user?: Pick<User, 'role'>): boolean {
		return user?.role === UserRole.ADMIN;
	}

	private hashToken(token: string): string {
		return createHash('sha256').update(token).digest('hex');
	}

	// Не раскрываем, существует ли пользователь с таким email
	async requestPasswordReset(mail: string): Promise<void> {
		const user = await this.usersRepository.findOne({ where: { mail } });
		if (!user) {
			return;
		}

		const rawToken = randomBytes(32).toString('hex');
		const tokenHash = this.hashToken(rawToken);
		const expiresAt = new Date(Date.now() + RESET_TTL_MS);

		await this.resetTokenRepository.save({
			user,
			tokenHash,
			expiresAt,
			usedAt: null
		});

		const resetUrl = `${this.mailService.getAppUrl().replace(/\/$/, '')}/recover?token=${rawToken}`;
		const mailBody = buildPasswordResetMail({ fio: user.fio, resetUrl });
		await this.mailService.sendMail({ to: user.mail, ...mailBody });

		this.audit.record({
			actor: { id: user.id, mail: user.mail },
			action: AuditActions.AUTH_PASSWORD_RESET_REQUEST,
			entity: 'user',
			entityId: user.id
		});
	}

	async updateProfile(userId: number, dto: UpdateProfileDto): Promise<User> {
		const user = await this.usersRepository.findOne({ where: { id: userId } });
		if (!user) {
			throw new UnauthorizedException();
		}

		user.fio = dto.fio;
		user.tel = dto.tel ?? null;
		await this.usersRepository.save(user);

		this.audit.record({
			actor: { id: user.id, mail: user.mail },
			action: AuditActions.AUTH_PROFILE_UPDATE,
			entity: 'user',
			entityId: user.id,
			meta: { hasTel: Boolean(user.tel) }
		});

		return user;
	}

	async changePassword(userId: number, dto: ChangePasswordDto): Promise<User> {
		if (dto.password !== dto.rePassword) {
			throw new BadRequestException('Пароли не совпадают');
		}

		const user = await this.usersRepository.findOne({ where: { id: userId } });
		if (!user) {
			throw new UnauthorizedException();
		}

		const currentOk = await verifyPassword(dto.currentPassword, user.password);
		if (!currentOk) {
			throw new BadRequestException('Неверный текущий пароль');
		}
		if (dto.password === dto.currentPassword) {
			throw new BadRequestException('Новый пароль совпадает с текущим');
		}

		user.password = await hashPassword(dto.password);
		user.tokenVersion = (user.tokenVersion ?? 0) + 1;
		await this.usersRepository.save(user);

		this.audit.record({
			actor: { id: user.id, mail: user.mail },
			action: AuditActions.AUTH_PASSWORD_CHANGE,
			entity: 'user',
			entityId: user.id
		});
		return user;
	}

	async revokeTokens(userId: number): Promise<void> {
		await this.usersRepository.increment({ id: userId }, 'tokenVersion', 1);
	}

	/** Гостевые заказы с той же почтой появляются в кабинете после входа или регистрации. */
	async attachGuestOrders(user: Pick<User, 'id' | 'mail'>): Promise<void> {
		const result = await this.dataSource.query(
			`UPDATE "order" SET "userId" = $1
			 WHERE "userId" IS NULL AND lower(mail) = lower($2)
			 RETURNING id`,
			[user.id, user.mail]
		);
		const rows: Array<{ id: number }> = Array.isArray(result)
			? result
			: (result?.rows ?? []);
		if (!rows.length) {
			return;
		}
		this.audit.record({
			actor: { id: user.id, mail: user.mail },
			action: AuditActions.ORDER_ATTACH_USER,
			entity: 'user',
			entityId: user.id,
			meta: { orderIds: rows.map((row) => row.id) }
		});
	}

	async resetPassword(dto: ResetPasswordDto): Promise<void> {
		if (dto.password !== dto.rePassword) {
			throw new BadRequestException('Пароли не совпадают');
		}

		const tokenHash = this.hashToken(dto.token);
		const record = await this.resetTokenRepository.findOne({
			where: {
				tokenHash,
				usedAt: IsNull(),
				expiresAt: MoreThan(new Date())
			},
			relations: { user: true }
		});

		if (!record?.user) {
			throw new BadRequestException(
				'Ссылка для сброса недействительна или устарела'
			);
		}

		record.user.password = await hashPassword(dto.password);
		record.user.tokenVersion = (record.user.tokenVersion ?? 0) + 1;
		await this.usersRepository.save(record.user);

		record.usedAt = new Date();
		await this.resetTokenRepository.save(record);

		// Инвалидируем остальные активные токены пользователя
		await this.resetTokenRepository
			.createQueryBuilder()
			.update(PasswordResetToken)
			.set({ usedAt: () => 'NOW()' })
			.where('"userId" = :userId', { userId: record.user.id })
			.andWhere('"usedAt" IS NULL')
			.execute();

		this.audit.record({
			actor: { id: record.user.id, mail: record.user.mail },
			action: AuditActions.AUTH_PASSWORD_RESET,
			entity: 'user',
			entityId: record.user.id
		});
	}
}
