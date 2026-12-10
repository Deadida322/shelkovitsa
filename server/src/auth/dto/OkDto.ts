import { Expose } from 'class-transformer';

export class OkDto {
	@Expose()
	ok!: boolean;
}
