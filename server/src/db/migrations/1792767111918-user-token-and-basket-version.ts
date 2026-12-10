import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserTokenAndBasketVersion1792767111918 implements MigrationInterface {
	name = 'UserTokenAndBasketVersion1792767111918';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(
			`ALTER TABLE "user" ADD "tokenVersion" integer NOT NULL DEFAULT 0`
		);
		await queryRunner.query(
			`ALTER TABLE "user" ADD "basketVersion" integer NOT NULL DEFAULT 0`
		);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "basketVersion"`);
		await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "tokenVersion"`);
	}
}
