import { Body, Controller, Get, Put, Req, SerializeOptions } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Auth } from 'src/decorators/auth';
import { BasketDto, UpdateBasketDto } from './dto/BasketDto';
import { UserService } from './user.service';

@ApiTags('User')
@ApiCookieAuth('access_token')
@Auth()
@Controller('user')
export class UserController {
	constructor(private readonly userService: UserService) {}

	@Get('basket')
	@SerializeOptions({ type: BasketDto })
	@ApiOperation({ summary: 'Корзина пользователя' })
	async getBasket(@Req() request: Request) {
		return this.userService.getBasket(request.user.id);
	}

	@Put('basket')
	@SerializeOptions({ type: BasketDto })
	@ApiOperation({ summary: 'Сохранить корзину, если версия не устарела' })
	@ApiBody({ type: UpdateBasketDto })
	async updateBasket(@Body() body: UpdateBasketDto, @Req() request: Request) {
		return this.userService.updateBasket(body.items, body.version, request.user.id);
	}
}
