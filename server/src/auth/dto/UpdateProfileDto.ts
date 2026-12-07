import { Transform } from 'class-transformer';
import {
	IsNotEmpty,
	IsOptional,
	IsPhoneNumber,
	IsString,
	Matches,
	MaxLength,
	MinLength,
	ValidateIf
} from 'class-validator';
import {
	FIO_MAX_LENGTH,
	FIO_MESSAGE,
	FIO_MIN_LENGTH,
	FIO_PATTERN,
	normalizeFio
} from 'src/helpers/fio';
import { normalizeRuPhone } from 'src/helpers/phone';

/** Пустой ввод → null (очистить телефон в профиле). */
function optionalRuPhoneOrNull(value: unknown): string | null {
	const normalized = normalizeRuPhone(value);
	if (normalized === '' || normalized == null) {
		return null;
	}
	return normalized;
}

export class UpdateProfileDto {
	@Transform(({ value }) => normalizeFio(value))
	@IsNotEmpty({ message: 'Укажите фамилию и имя' })
	@IsString()
	@MinLength(FIO_MIN_LENGTH, { message: FIO_MESSAGE })
	@MaxLength(FIO_MAX_LENGTH, { message: FIO_MESSAGE })
	@Matches(FIO_PATTERN, { message: FIO_MESSAGE })
	fio: string;

	@Transform(({ value }) => optionalRuPhoneOrNull(value))
	@IsOptional()
	@ValidateIf((_, v) => v != null && v !== '')
	@IsPhoneNumber(undefined, { message: 'Некорректный номер телефона' })
	tel?: string | null;
}
