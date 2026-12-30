import { useMemo, useState } from "react";
import useSWR from "swr";
import { Eraser, Printer, Search } from "lucide-react";

import { Product } from "../types/product";
import { Code128Barcode } from "../components/code128-barcode";
import {
	type LabelCodeType,
	useProductLabelsStore,
} from "../stores/product-labels-store";
import { filterProducts } from "../utils/filterProducts";
import { fetcher } from "../utils/fetcher";
import QRCode from "react-qr-code";

// How many products are drawn in the list and taken by "Обрати всі"
const VISIBLE_LIMIT = 300;

// Label size used by every page that prints product tags.
export const PRODUCT_LABEL_WIDTH_CM = 5.2;
export const PRODUCT_LABEL_HEIGHT_CM = 2.1;

export default function ProductLabelsPage() {
	const { data: products, isLoading } = useSWR("app/product", () =>
		fetcher<Product[]>({
			url: "/shop/hs/app/product",
			method: "GET",
		}),
	);
	const codeType = useProductLabelsStore((state) => state.codeType);
	const widthCm = PRODUCT_LABEL_WIDTH_CM;
	const heightCm = PRODUCT_LABEL_HEIGHT_CM;
	const setCodeType = useProductLabelsStore((state) => state.setCodeType);
	const skipNameParts = useProductLabelsStore((state) => state.skipNameParts);
	const setSkipNameParts = useProductLabelsStore(
		(state) => state.setSkipNameParts,
	);
	const [query, setQuery] = useState("");
	const [selected, setSelected] = useState<Record<string, boolean>>({});

	const filteredProducts = useMemo(
		() =>
			(products ?? []).filter((product) =>
				filterProducts(product, query, false, false),
			),
		[products, query],
	);
	const visibleProducts = filteredProducts.slice(0, VISIBLE_LIMIT);

	// Labels are printed in list order
	const selectedProducts = useMemo(
		() => (products ?? []).filter((product) => selected[product.ref]),
		[products, selected],
	);

	function toggleProduct(ref: string) {
		setSelected((prev) => ({ ...prev, [ref]: !prev[ref] }));
	}

	function selectVisible() {
		setSelected((prev) => {
			const next = { ...prev };
			for (const product of visibleProducts) next[product.ref] = true;
			return next;
		});
	}

	return (
		<main className="flex h-full flex-col overflow-hidden print:h-auto print:overflow-visible">
			<div className="print:hidden sticky top-0 z-10 bg-white border-b-2 p-2 flex flex-wrap items-center gap-2">
				<label className="flex items-center gap-2 border-2 rounded-lg px-2 h-9">
					<Search className="size-4 text-gray-500" />
					<input
						className="outline-none w-52"
						placeholder="Пошук товару"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</label>
				<button
					className="border-2 rounded-lg px-3 h-9 hover:bg-slate-100 disabled:opacity-40"
					onClick={selectVisible}
					disabled={!visibleProducts.length}
				>
					Обрати всі
				</button>
				<div className="grow" />
				<label
					className="flex items-center gap-1 border-2 rounded-lg px-2 h-9"
					title="Цей текст видаляється з надрукованого коду на мітці"
				>
					<span className="text-sm text-gray-600">Обрізати</span>
					<input
						className="outline-none w-24"
						value={skipNameParts}
						onChange={(e) => setSkipNameParts(e.target.value)}
					/>
				</label>
				<select
					className="border-2 rounded-lg px-2 h-9"
					aria-label="Тип коду"
					value={codeType}
					onChange={(e) => setCodeType(e.target.value as LabelCodeType)}
				>
					<option value="qr">QR-код</option>
					<option value="barcode">Штрих-код</option>
				</select>
				<span className="text-sm text-gray-600">
					{selectedProducts.length} міток
				</span>
				<button
					className="border-2 rounded-lg px-3 h-9 flex items-center gap-1 hover:bg-slate-100 disabled:opacity-40"
					disabled={!selectedProducts.length}
					onClick={() => setSelected({})}
				>
					<Eraser className="size-4" /> Очистити
				</button>
				<button
					className="border-2 rounded-lg px-3 h-9 bg-sky-600 text-white hover:bg-sky-500 flex items-center gap-1 disabled:opacity-40"
					disabled={!selectedProducts.length}
					onClick={() => window.print()}
				>
					<Printer className="size-4" /> Друк
				</button>
			</div>

			<div className="flex grow min-h-0 flex-col lg:flex-row print:h-auto print:overflow-visible">
				<section className="print:hidden w-full lg:w-1/3 xl:w-1/4 overflow-y-auto p-2 lg:border-e-2 max-h-[45vh] lg:max-h-none">
					{isLoading ? (
						<div className="h-24 flex items-center justify-center text-gray-400">
							Завантаження товарів...
						</div>
					) : null}
					{!isLoading && !visibleProducts.length ? (
						<div className="h-32 flex items-center justify-center text-gray-400 text-center px-4">
							Товарів не знайдено
						</div>
					) : null}
					{visibleProducts.map((product) => (
						<label
							key={product.ref}
							className="flex items-center gap-2 border-b py-2 pr-2 cursor-pointer hover:bg-slate-50"
						>
							<input
								type="checkbox"
								checked={!!selected[product.ref]}
								onChange={() => toggleProduct(product.ref)}
							/>
							<span className="w-20 shrink-0 tabular-nums text-gray-600">
								{product.searchCode}
							</span>
							<span className="min-w-0 flex-1 truncate">{product.name}</span>
						</label>
					))}
					{filteredProducts.length > visibleProducts.length ? (
						<div className="p-2 text-sm text-gray-500">
							Показано {visibleProducts.length} з {filteredProducts.length}.
							Уточніть пошук, щоб побачити решту.
						</div>
					) : null}
				</section>

				<section className="grow overflow-auto p-2 print:overflow-visible print:p-0">
					{!selectedProducts.length ? (
						<div className="print:hidden h-64 flex items-center justify-center text-gray-400 text-xl text-center px-4">
							Оберіть товари для друку міток
						</div>
					) : null}
					<div
						className="grid gap-0.5 justify-items-start print:gap-0"
						style={{ gridTemplateColumns: `repeat(auto-fill, ${widthCm}cm)` }}
					>
						{selectedProducts.map((product) => (
							<ProductLabel
								key={product.ref}
								code={`1_${product.searchCode}`}
								text={(product.searchCode ?? "").replace(skipNameParts, "")}
								codeType={codeType}
								widthCm={widthCm}
								heightCm={heightCm}
							/>
						))}
					</div>
				</section>
			</div>
		</main>
	);
}

const CM_TO_PX = 96 / 2.54;
// The same width as the border-2 class of the label
const LABEL_BORDER_CM = 2 / CM_TO_PX;
const LABEL_PADDING_CM = 0.15;
const LABEL_GAP_CM = 0.1;
const MIN_FONT_CM = 0.15;

// Largest font size in cm at which the text fits into the given number of
// lines of the given width
function fontSizeFor(
	name: string,
	widthCm: number,
	lines: number,
	maxCm: number,
) {
	const fitCm = (lines * widthCm) / (0.6 * name.length);
	return Math.max(MIN_FONT_CM, Math.min(maxCm, fitCm));
}

type ProductLabelProps = {
	// What the QR code or the barcode contains
	code: string;
	// The text printed next to or under the code
	text: string;
	codeType: LabelCodeType;
	// Size of the printed label
	widthCm: number;
	heightCm: number;
};

// Unlike place labels, product labels print without a border
export function ProductLabel({
	code,
	text,
	codeType,
	widthCm,
	heightCm,
}: ProductLabelProps) {
	const innerWidth = widthCm - 2 * (LABEL_PADDING_CM + LABEL_BORDER_CM);
	const innerHeight = heightCm - 2 * (LABEL_PADDING_CM + LABEL_BORDER_CM);
	// cm units keep the printed label at the requested size
	const boxStyle = {
		width: `${widthCm}cm`,
		height: `${heightCm}cm`,
		padding: `${LABEL_PADDING_CM}cm`,
		gap: `${LABEL_GAP_CM}cm`,
	};
	const textClassName =
		"flex min-w-0 items-center justify-center overflow-hidden text-center font-bold leading-tight break-all";

	if (codeType === "qr") {
		// The code is square and as tall as the label, unless the label is too
		// narrow for a text next to it
		const side = Math.min(innerHeight, innerWidth / 2);
		// The text may use two lines next to the code
		const fontSize = fontSizeFor(
			text,
			innerWidth - side - LABEL_GAP_CM,
			2,
			innerHeight * 0.74,
		);
		return (
			<div
				className="flex border-2 border-black break-inside-avoid print:border-0"
				style={boxStyle}
			>
				<div
					className="flex shrink-0 self-center"
					style={{ width: `${side}cm`, height: `${side}cm` }}
				>
					<QRCode value={code} size={Math.round(side * CM_TO_PX)} />
				</div>
				<div className={textClassName} style={{ fontSize: `${fontSize}cm` }}>
					{text}
				</div>
			</div>
		);
	}

	// A linear barcode needs the whole width of the label to stay scannable,
	// so the text goes below it
	const codeHeight = innerHeight * 0.55;
	return (
		<div className="flex flex-col items-center justify-center border-2 border-black break-inside-avoid print:border-0 py-1">
			<div className="flex shrink-0" style={{ height: `${codeHeight}cm` }}>
				<Code128Barcode
					value={code}
					width={innerWidth * CM_TO_PX}
					height={codeHeight * CM_TO_PX}
				/>
			</div>
			<div
				className={`${textClassName} leading-none`}
				style={{
					fontSize: `${fontSizeFor(text, innerWidth, 1, innerHeight * 0.72)}cm`,
					lineHeight: 0.9,
				}}
			>
				{text}
			</div>
		</div>
	);
}
