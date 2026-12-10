import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from 'src/db/entities/User';
import { verifyPassword } from 'src/helpers/authHelper';
import { Repository } from 'typeorm';
import { BasketItemDto } from './dto/BasketItemDto';

@Injectable()
export class UserService {
	constructor(
		@InjectRepository(User)
		private readonly usersRepository: Repository<User>
	) {}

	async findOneByMailAndPass(mail: string, password: string): Promise<User | null> {
		const user = await this.usersRepository.findOne({ where: { mail } });
		if (!user || !(await verifyPassword(password, user.password))) {
			return null;
		}
		return user;
	}

	async findActiveByMailAndId(mail: string, id: number): Promise<User | null> {
		return this.usersRepository.findOne({
			where: {
				mail,
				id
			}
		});
	}

	async updateBasket(items: BasketItemDto[], version: number, userId: number) {
		const updated = await this.usersRepository
			.createQueryBuilder()
			.update(User)
			.set({
				basket: items,
				basketVersion: () => '"basketVersion" + 1'
			})
			.where('id = :id AND "basketVersion" = :version', { id: userId, version })
			.execute();

		if (!updated.affected) {
			const current = await this.getBasket(userId);
			throw new ConflictException({
				message: 'Корзина изменилась в другой вкладке',
				items: current.items,
				version: current.version
			});
		}

		return { items, version: version + 1 };
	}

	async getBasket(userId: number) {
		const user = await this.usersRepository.findOne({ where: { id: userId } });
		return {
			items: (user?.basket as BasketItemDto[] | null) ?? [],
			version: user?.basketVersion ?? 0
		};
	}
}
