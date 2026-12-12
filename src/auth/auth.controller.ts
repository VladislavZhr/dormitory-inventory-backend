// src/auth/auth.controller.ts
import { Controller, Post, Body, Request, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBody, ApiResponse } from '@nestjs/swagger';
import { LoginDto } from './dto/login.dto';
import { LoginResponseDto } from './dto/login-response.dto';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { LoginThrottlerGuard } from './guards/login-throttler.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @UseGuards(LoginThrottlerGuard, LocalAuthGuard) // спершу ліміт спроб, потім перевірка пароля
  @Post('login')
  @ApiOperation({ summary: 'Вхід користувача за іменем користувача та паролем' })
  @ApiBody({ type: LoginDto })
  @ApiResponse({
    status: 201,
    description: 'Успішна авторизація, повертається JWT токен',
    type: LoginResponseDto,
  })
  async login(@Body() _dto: LoginDto, @Request() req: any) {
    const { id, username } = req.user;
    return this.authService.signToken({ id, username });
  }
}
