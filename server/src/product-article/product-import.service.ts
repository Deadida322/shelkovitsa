import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Product } from 'src/db/entities/Product';
import { ProductArticle } from 'src/db/entities/ProductArticle';
import { ProductCategory } from 'src/db/entities/ProductCategory';
import { ProductColor } from 'src/db/entities/ProductColor';
import { ProductFile } from 'src/db/entities/ProductFile';
import { ProductSize } from 'src/db/entities/ProductSize';
import { ProductSubcategory } from 'src/db/entities/ProductSubcategory';
import {
	buildXlsx,
	ExcelFileError,
	readSheetRows,
	SheetRow
} from 'src/helpers/excelHelper';
import { downloadImage } from 'src/helpers/imageDownloadHelper';
import { FILE_STORAGE, FileStorage } from 'src/storage/storage.types';
import { rublesToKopecks } from 'src/helpers/money';
import { capitalizeFirstLetter } from 'src/helpers/stringHelper';
import { ParseProductArticleDto } from './dto/ParseProductArticleDto';
import {
	isExcludedCategory,
	loadColorMap,
	loadSizeMap,
	normalizeBrand,
	normalizeSubcategory,
	normalizeSupplierSize,
	parseAmount,
	SUPPLIER_COLUMNS
} from './supplier-format';
import { UploadProductArticleFileDto } from './dto/UploadProductArticleFileDto';

// для совместимости импортов (тесты, сид)
export { parseAmount };

const COLUMNS = SUPPLIER_COLUMNS;

// Что нужно докачать после коммита строки: сеть не должна держать транзакцию
interface PendingImages {
	article: ProductArticle;
	color: ProductColor;
	colorUrl?: string;
	imageUrls: string[];
}

interface PreparedRow {
	number: number;
	values: unknown[];
	product?: ParseProductArticleDto;
	mappedColor?: string;
	mappedSize?: string;
	error?: string;
}

export interface ImportPreview {
	dryRun: true;
	accepted: number;
	rejected: number;
	wouldClearCatalog: boolean;
	positions: Array<{
		row: number;
		article: string;
		color: string;
		size: string;
		amount: number;
	}>;
	errors: Array<{ row: number; message: string }>;
}

/**
 * Импорт каталога из Excel-выгрузки поставщика.
 * Каждая строка — вариант товара (артикул + цвет + размер) со своей транзакцией;
 * строки с ошибками возвращаются отдельным Excel-файлом.
 */
@Injectable()
export class ProductImportService {
	private readonly logger = new Logger(ProductImportService.name);

	constructor(
		private readonly dataSource: DataSource,
		@Inject(FILE_STORAGE) private readonly storage: FileStorage
	) {}

	// Скачать картинку поставщика и положить в хранилище; возвращает ключ (имя файла)
	private async downloadToStorage(url: string, prefix: string, name: string) {
		const image = await downloadImage(url, prefix, name);
		await this.storage.save(image.key, image.buffer, image.contentType);
		return image.key;
	}

	/** Разбор файла без записи: дубли позиции — ошибки, остатки не складываются. */
	async previewFromExcel(
		filePath: string,
		options: UploadProductArticleFileDto
	): Promise<ImportPreview> {
		const prepared = await this.prepareRows(filePath);
		return this.toPreview(prepared, options.isDeletedOther === true);
	}

	async importFromExcel(
		filePath: string,
		options: UploadProductArticleFileDto,
		// для быстрого сида без сети картинки можно не качать
		{ downloadImages = true }: { downloadImages?: boolean } = {}
	): Promise<Buffer> {
		const prepared = await this.prepareRows(filePath);
		const errorRows: unknown[][] = prepared
			.filter((row) => row.error)
			.map((row) => [...row.values, '', row.error]);

		if (options.isDeletedOther) {
			await this.clearCatalog();
		}

		for (const row of prepared) {
			if (row.error || !row.product || !row.mappedColor || !row.mappedSize) {
				continue;
			}
			try {
				const pending = await this.importRow(
					row.product,
					row.mappedColor,
					row.mappedSize
				);
				if (downloadImages) {
					await this.downloadImages(pending);
				}
			} catch (err) {
				errorRows.push([
					...row.values,
					'',
					`Строка ${row.number}: `,
					String(err)
				]);
			}
		}

		return buildXlsx(errorRows.length ? 'Ошибки' : 'Ошибок нет', errorRows);
	}

	private async prepareRows(filePath: string): Promise<PreparedRow[]> {
		const colorMap = await loadColorMap();
		const sizeMap = await loadSizeMap();
		const knownColors = new Set(
			(
				await this.dataSource.getRepository(ProductColor).find({
					select: { name: true }
				})
			).map((color) => color.name)
		);
		const prepared: PreparedRow[] = [];
		let rowCount = 0;
		let isFirstRow = true;

		await this.readRows(filePath, ({ number, values }) => {
			rowCount++;
			// строка заголовка выгрузки («Код», «Категория», …, «Цена»)
			if (isFirstRow) {
				isFirstRow = false;
				if (Number.isNaN(Number(values[COLUMNS.price]))) {
					return;
				}
			}

			const product = this.readRow(values);
			const row: PreparedRow = { number, values, product };
			if (isExcludedCategory(product.productCategory)) {
				row.error = `В строке ${number} категория «${product.productCategory}» не импортируется (служебная: образцы, некондиция, уценка)`;
			} else {
				const missing = this.findMissingFields(product);
				if (missing.length) {
					row.error = `В строке ${number} отсутствуют обязательные поля: ${missing.join(', ')}`;
				}
			}

			if (!row.error) {
				const mappedColor = colorMap.get(product.color.name);
				const mappedSize = sizeMap.get(product.size.toUpperCase());
				if (!mappedColor) {
					row.error = `Строка ${number}: ${String(new Error('Нет такого цвета в файле преобразования'))}`;
				} else if (!knownColors.has(mappedColor)) {
					row.error = `Строка ${number}: ${String(new Error('В БД не найден такой цвет'))}`;
				} else if (!mappedSize) {
					row.error = `Строка ${number}: ${String(new Error('Нет такого размера в файле преобразования'))}`;
				} else {
					row.mappedColor = mappedColor;
					row.mappedSize = mappedSize;
				}
			}

			prepared.push(row);
		});

		if (!rowCount) {
			throw new BadRequestException(
				'В файле нет данных на первом листе (пустой файл или неверный формат)'
			);
		}

		this.markDuplicatePositions(prepared);
		return prepared;
	}

	/** Один и тот же вариант каталога в файле — ошибка на каждой такой строке. */
	private markDuplicatePositions(rows: PreparedRow[]) {
		const groups = new Map<string, PreparedRow[]>();
		for (const row of rows) {
			if (row.error || !row.product || !row.mappedColor || !row.mappedSize) {
				continue;
			}
			const key = `${row.product.article}\0${row.mappedColor}\0${row.mappedSize}`;
			const list = groups.get(key) ?? [];
			list.push(row);
			groups.set(key, list);
		}

		for (const list of groups.values()) {
			if (list.length < 2) {
				continue;
			}
			const numbers = list.map((row) => row.number).join(', ');
			const sample = list[0];
			for (const row of list) {
				row.error =
					`Строка ${row.number}: Позиция повторяется в строках ${numbers} ` +
					`(артикул ${sample.product?.article}, цвет «${sample.mappedColor}», размер ${sample.mappedSize}). ` +
					'Остатки не складываются';
			}
		}
	}

	private toPreview(rows: PreparedRow[], wouldClearCatalog: boolean): ImportPreview {
		const accepted = rows.filter((row) => !row.error);
		const rejected = rows.filter((row) => row.error);
		return {
			dryRun: true,
			accepted: accepted.length,
			rejected: rejected.length,
			wouldClearCatalog,
			positions: accepted.map((row) => ({
				row: row.number,
				article: row.product?.article ?? '',
				color: row.mappedColor ?? '',
				size: row.mappedSize ?? '',
				amount: row.product?.amount ?? 0
			})),
			errors: rejected.map((row) => ({
				row: row.number,
				message: row.error ?? ''
			}))
		};
	}

	// Строки файла по одной; ошибка формата или лимита — 400 с понятным текстом
	private async readRows(
		filePath: string,
		handle: (row: SheetRow) => void | Promise<void>
	) {
		try {
			for await (const row of readSheetRows(filePath)) {
				await handle(row);
			}
		} catch (error) {
			if (error instanceof ExcelFileError) {
				throw new BadRequestException(error.message);
			}
			throw error;
		}
	}

	private readRow(rowValues: unknown[]): ParseProductArticleDto {
		const cell = (idx: number): string =>
			rowValues[idx] === undefined || rowValues[idx] === null
				? ''
				: String(rowValues[idx]).trim();
		const optional = (idx: number): string | undefined => cell(idx) || undefined;

		return {
			article: cell(COLUMNS.article),
			color: {
				name: cell(COLUMNS.colorName)
					? capitalizeFirstLetter(cell(COLUMNS.colorName))
					: '',
				url: cell(COLUMNS.colorUrl)
			},
			size: normalizeSupplierSize(rowValues[COLUMNS.size]),
			amount: parseAmount(rowValues[COLUMNS.amount]),
			// Excel — рубли (дробь); в БД/API — копейки
			price: rublesToKopecks(rowValues[COLUMNS.price]),
			country: optional(COLUMNS.country),
			description: optional(COLUMNS.description),
			brand: normalizeBrand(optional(COLUMNS.brand)),
			composition: optional(COLUMNS.composition),
			productCategory: cell(COLUMNS.productCategory),
			productSubcategory: normalizeSubcategory(cell(COLUMNS.productSubcategory)),
			name: optional(COLUMNS.name),
			imageUrls: cell(COLUMNS.imageUrls)
				.split(';')
				.map((url) => url.trim())
				.filter(Boolean)
		};
	}

	private findMissingFields(product: ParseProductArticleDto): string[] {
		const missing: string[] = [];
		if (!product.article) missing.push('article');
		if (product.price == null || !(product.price > 0)) missing.push('price');
		if (product.amount === null || Number.isNaN(product.amount))
			missing.push('amount');
		if (!product.color.name) missing.push('color.name');
		if (!product.size) missing.push('size');
		if (!product.productCategory) missing.push('productCategory');
		if (!product.productSubcategory) missing.push('productSubcategory');
		return missing;
	}

	private async importRow(
		productDto: ParseProductArticleDto,
		mappedColor: string,
		mappedSize: string
	): Promise<PendingImages> {
		return this.dataSource.transaction(async (manager) => {
			const productSubcategory = await this.findOrCreateSubcategory(
				manager,
				productDto
			);

			const article = await this.upsertArticle(
				manager,
				productDto,
				productSubcategory
			);

			const color = await manager.findOne(ProductColor, {
				where: { name: mappedColor }
			});
			if (!color) {
				throw new Error(`В БД не найден такой цвет`);
			}

			let size = await manager.findOne(ProductSize, {
				where: { name: mappedSize }
			});
			if (!size) {
				size = await manager.save(ProductSize, { name: mappedSize });
			}

			const existProduct = await manager.findOne(Product, {
				where: {
					productArticle: { id: article.id },
					productColor: { id: color.id },
					productSize: { id: size.id }
				},
				// вариант мог уйти в архив при прошлой замене каталога
				withDeleted: true
			});
			if (existProduct) {
				await manager.update(Product, existProduct.id, {
					amount: productDto.amount,
					deleted_at: null
				});
			} else {
				await manager.save(Product, {
					amount: productDto.amount,
					productColor: color,
					productSize: size,
					productArticle: article
				});
			}

			return {
				article,
				color,
				colorUrl: productDto.color.url || undefined,
				imageUrls: productDto.imageUrls
			};
		});
	}

	// Категории и подкатегории из выгрузки создаются автоматически
	private async findOrCreateSubcategory(
		manager: EntityManager,
		productDto: ParseProductArticleDto
	): Promise<ProductSubcategory> {
		const category =
			(await manager.findOne(ProductCategory, {
				where: { name: productDto.productCategory }
			})) ??
			(await manager.save(ProductCategory, { name: productDto.productCategory }));

		return (
			(await manager.findOne(ProductSubcategory, {
				where: {
					name: productDto.productSubcategory,
					productCategory: { id: category.id }
				}
			})) ??
			(await manager.save(ProductSubcategory, {
				name: productDto.productSubcategory,
				productCategory: category
			}))
		);
	}

	private async upsertArticle(
		manager: EntityManager,
		productDto: ParseProductArticleDto,
		productSubcategory: ProductSubcategory
	): Promise<ProductArticle> {
		const fields = {
			price: productDto.price,
			country: productDto.country,
			name: productDto.name,
			description: productDto.description,
			brand: productDto.brand,
			composition: productDto.composition,
			productSubcategory
		};

		const existing = await manager.findOne(ProductArticle, {
			where: { article: productDto.article },
			withDeleted: true
		});
		if (!existing) {
			return manager.save(ProductArticle, {
				article: productDto.article,
				...fields
			});
		}

		// артикул из архива возвращается в каталог (скрытым — публикует админ)
		await manager.update(ProductArticle, existing.id, {
			...fields,
			deleted_at: null
		});
		return existing;
	}

	// Ошибка скачивания картинки не должна ронять импорт строки
	private async downloadImages({ article, color, colorUrl, imageUrls }: PendingImages) {
		const manager = this.dataSource.manager;

		if (colorUrl && !color.url) {
			let image: string | undefined;
			try {
				image = await this.downloadToStorage(colorUrl, 'color', color.name);
			} catch (error) {
				this.logImageError(`цвета "${color.name}"`, colorUrl, error);
			}
			await manager.update(
				ProductColor,
				{ id: color.id },
				{ url: colorUrl, image }
			);
		}

		if (!imageUrls.length) {
			return;
		}

		const existingFiles = await manager.find(ProductFile, {
			where: { productArticle: { id: article.id } }
		});
		const knownUrls = new Set(existingFiles.map((file) => file.url));
		// Первая успешно загруженная картинка становится логотипом, если его ещё нет
		let needsLogo = existingFiles.length === 0;

		for (const url of imageUrls) {
			if (knownUrls.has(url)) {
				continue;
			}
			try {
				const name = await this.downloadToStorage(
					url,
					'product',
					article.article
				);
				await manager.save(ProductFile, {
					name,
					url,
					isLogo: needsLogo,
					productArticle: article
				});
				knownUrls.add(url);
				needsLogo = false;
			} catch (error) {
				this.logImageError(`продукта "${article.article}"`, url, error);
			}
		}
	}

	private logImageError(target: string, url: string, error: unknown) {
		const message = error instanceof Error ? error.message : String(error);
		this.logger.warn(
			`[Импорт] Не удалось скачать изображение ${target} (URL: ${url}): ${message}`
		);
	}

	/**
	 * Полная замена каталога: товары и артикулы, на которые есть заказы,
	 * помечаются удалёнными, остальные удаляются физически.
	 */
	private async clearCatalog() {
		await this.dataSource.transaction(async (manager) => {
			const products = await manager.find(Product, {
				relations: { orderProducts: true },
				withDeleted: true
			});
			const ordered = products
				.filter((p) => p.orderProducts?.length)
				.map((p) => p.id);
			const unordered = products
				.filter((p) => !p.orderProducts?.length)
				.map((p) => p.id);
			if (ordered.length) await manager.softDelete(Product, ordered);
			if (unordered.length) await manager.delete(Product, unordered);

			// у артикула остались варианты — значит, на них есть заказы: в архив
			const articles = await manager.find(ProductArticle, {
				relations: { products: true },
				withDeleted: true
			});
			const withOrders = articles
				.filter((a) => a.products?.length)
				.map((a) => a.id);
			const withoutProducts = articles
				.filter((a) => !a.products?.length)
				.map((a) => a.id);
			if (withOrders.length) {
				await manager.update(ProductArticle, withOrders, { isVisible: false });
				await manager.softDelete(ProductArticle, withOrders);
			}
			// фото удаляются каскадом (product_file.productArticleId ON DELETE CASCADE)
			if (withoutProducts.length)
				await manager.delete(ProductArticle, withoutProducts);
		});
	}
}
