import { Entity, Column, PrimaryGeneratedColumn, OneToMany } from 'typeorm';
import { SoftDeleteEntity } from './BaseEntity';
import { Type } from 'class-transformer';
import { Order } from './Order';

export enum UserRole {
	CUSTOMER = 'customer',
	ADMIN = 'admin'
}

@Entity()
export class User extends SoftDeleteEntity {
	@PrimaryGeneratedColumn()
	id!: number;

	@Column()
	fio!: string;

	@Column({ unique: true })
	mail!: string;

	/** E.164 (+7…); у старых пользователей может быть null */
	@Column({ type: 'varchar', nullable: true })
	tel?: string | null;

	@Column()
	password!: string;

	/** Растёт при смене пароля, сбросе и выходе — старые JWT перестают подходить */
	@Column({ type: 'int', default: 0 })
	tokenVersion!: number;

	/** Оптимистичная версия корзины: чужая вкладка получает 409 */
	@Column({ type: 'int', default: 0 })
	basketVersion!: number;

	@Column({
		type: 'enum',
		enum: UserRole,
		default: UserRole.CUSTOMER
	})
	role!: UserRole;

	@Column({
		type: 'jsonb',
		nullable: true
	})
	basket?: object[] | null;

	@Type(() => Order)
	@OneToMany(() => Order, (order) => order.user)
	orders?: Order[];
}
