import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, Min, ValidateNested } from 'class-validator';
import { BasketItemDto } from './BasketItemDto';

export class BasketDto {
	@ApiProperty({ type: [BasketItemDto] })
	@Expose()
	@IsArray()
	@ValidateNested({ each: true })
	@Type(() => BasketItemDto)
	items!: BasketItemDto[];

	@ApiProperty()
	@Expose()
	@IsInt()
	@Min(0)
	version!: number;
}

export class UpdateBasketDto {
	@ApiProperty({ type: [BasketItemDto] })
	@IsArray()
	@ArrayMaxSize(100)
	@ValidateNested({ each: true })
	@Type(() => BasketItemDto)
	items!: BasketItemDto[];

	@ApiProperty()
	@IsInt()
	@Min(0)
	version!: number;
}
