import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import {
	EllipsisVertical,
	Image,
	PanelRightClose,
	PanelRightOpen,
} from "lucide-react";

import PhotoViewer from "../photo-viewer";
import { ProductDetailsDialog } from "./product-details-dialog/product-details-dialog-state";

import Show from "../../utils/Show";

import { usePosStore } from "../../stores/pos-store";
import { useCartStore } from "../../stores/cart-store";

import { FTSProduct } from "../../types/product";
import { useHotkey } from "@tanstack/react-hotkeys";
import { getShortcutsLayer } from "../../utils/getShortcutsLayer";
import { useBarcodeScanner } from "../../hooks/useBarcodeScanner";
import useSWR from "swr";
import { Product } from "../../api/product";
import { useConfig } from "../../stores/config-store";
import { Base64 } from "js-base64";
import { fromIdToCode } from "../../utils/fromIdToCode";

const cellStyles = "border px-1 py-2 box-border";

const columns = [
	{
		label: "Код",
		width: "48px",
	},
	{
		label: "Артикул",
		width: "200px",
	},
	{
		label: "Назва",
		width: "100%",
	},
	{
		label: "Виробник",
		width: "150px",
	},
	{
		label: "Ціна",
		width: "79px",
	},
	{
		label: "Наяв.",
		width: "100px",
	},
	{
		label: "Місце 1",
		width: "200px",
	},
	{
		label: "Місце 2",
		width: "200px",
	},
];

type ProductSectionProps = {
	items: FTSProduct[];
	isLoading: boolean;
	error: any;
};

function extractFoundByValue(text: string = "") {
	const indexOfDots = text.indexOf(":");
	const startPos = text.indexOf("<b>");
	const endPos = text.lastIndexOf("</b>");
	// return text;
	if (text.includes("Код")) {
		return text.replace(":", "");
	}
	// if(endPos - startPos > 20){
	// 	const firstEnd = text.indexOf("</b>");
	// 	const lastEnd = text.indexOf("<b>");

	// 	return text.slice(0,indexOfDots) + " " + text.slice(startPos,firstEnd) + " ... "+ text.slice(lastEnd, endPos);

	// }

	return text.slice(0, indexOfDots) + " " + text.slice(startPos, endPos);
}

export default function ProductsSection({
	items,
	isLoading,
	error,
}: ProductSectionProps) {
	const cartHeight = usePosStore((state) => state.cartHeight);
	const addToCart = useCartStore((state) => state.addToCart);

	const itemsListRef = useRef<HTMLDivElement>(null);
	const currentListItemRef = useRef<HTMLDivElement>(null);

	const [selectedProduct, setSelectedProduct] = useState<
		FTSProduct | undefined
	>();
	const [photo, setPhoto] = useState<string | undefined>();

	function onDoubleClick(product: FTSProduct) {
		addToCart({ ...product, quantity: 1 });
	}

	useBarcodeScanner({
		onScanStart: () => {
			setSelectedProduct(undefined);
		},
	});

	useHotkey("Enter", () => {
		if (!selectedProduct) {
			return;
		}

		if (!items.length) {
			return;
		}

		if (getShortcutsLayer() !== "page") {
			return;
		}

		addToCart({ ...selectedProduct, quantity: 1 });
	});

	useEffect(() => {
		const handler = (event: KeyboardEvent) => {
			let direction = 1;
			if (event.key === "ArrowDown") {
			} else if (event.key === "ArrowUp") {
				direction = -1;
			} else {
				return;
			}
			const scrollPosition = itemsListRef.current?.scrollTop || 0;
			const elementHeight = currentListItemRef.current?.clientHeight || 0;
			itemsListRef.current?.scrollTo({
				top: scrollPosition + direction * elementHeight,
			});

			setSelectedProduct((p) => {
				if (!p) {
					return p;
				}
				if (!items) {
					return p;
				}
				const index = items?.findIndex((el) => el.id === p.id) || 0;
				if (
					(index === items.length - 1 && direction === 1) ||
					(index === 0 && direction === -1)
				) {
					return p;
				}

				return items[index + direction];
			});
		};
		window.addEventListener("keydown", handler);
		return () => window.removeEventListener("keydown", handler);
	}, [items]);

	return (
		<div
			className="flex px-2 min-h-0"
			style={{ paddingBottom: `${cartHeight}px` }}
		>
			<div className="flex flex-col overflow-y-auto w-full">
				<PhotoViewer photo={photo} />

				<div className="flex select-none">
					<div className="w-6 shrink-0"></div>
					{columns.map((column) => (
						<Cell key={`cell_${column.label}`} width={column.width}>
							{column.label}
						</Cell>
					))}
				</div>
				{!isLoading && !items.length && !error ? (
					<div className="h-96 flex items-center justify-center select-none">
						<span className="text-3xl">Нічого не знайдено</span>
					</div>
				) : null}
				{error ? (
					<div className="h-96 flex items-center justify-center select-none">
						<span className="text-3xl">Помилка</span>
					</div>
				) : null}
				<div ref={itemsListRef} className="overflow-y-auto grow">
					{!isLoading &&
						items?.slice(0, 100)?.map((product) => (
							<div
								ref={
									product.id === selectedProduct?.id ? currentListItemRef : null
								}
								className={`flex select-none hover:bg-slate-100 ${product.needToSell ? "bg-green-200 hover:bg-green-300" : ""} ${product.id === selectedProduct?.id ? "bg-slate-300 hover:bg-slate-300" : ""}`}
								key={product.id}
								onDoubleClick={() => onDoubleClick(product)}
								onMouseDown={() => setSelectedProduct(product)}
							>
								<div
									className="w-6 shrink-0 flex items-center justify-center"
									onMouseEnter={() => setPhoto(product.photoUrl)}
									onMouseLeave={() => setPhoto(undefined)}
								>
									{product.photoUrl ? (
										<Image className="cursor-pointer size-5" />
									) : null}
								</div>
								<Cell width={columns[0].width}>{fromIdToCode(product.id)}</Cell>
								<Cell
									width={columns[1].width}
									style={{ wordWrap: "break-word" }}
								>
									{product.article}
									<Show when={product.oem.length && product.article.length}>
										<br />
									</Show>
									{product.oem}
								</Cell>
								<Cell width="100%" className="flex flex-col justify-between">
									<div className="flex justify-between">
										{product.name}
										<button
											onClick={() => ProductDetailsDialog.openPopup(product)}
											className="flex w-8 justify-end"
										>
											<EllipsisVertical />
										</button>
									</div>
									<span className="text-xs text-gray-600 mt-1 flex">
										Знайдено:
										<span
											dangerouslySetInnerHTML={{
												__html: `<span class="line-clamp-1 h-4 flex gap-1">${extractFoundByValue(product.foundBy)}</span>`,
											}}
										></span>
									</span>
								</Cell>
								<Cell width={columns[3].width}>
									<span className="line-clamp-1" title={product.brand}>
										{product.brand}
									</span>
								</Cell>
								<Cell width={columns[4].width}>
									{product.price?.toFixed(2)}
								</Cell>
								<Cell width={columns[5].width}>
									{product.quantity ? (
										<>
											<span className="font-semibold">{product.quantity}</span>{" "}
											{product?.units}
										</>
									) : (
										<span className="text-red-700 font-bold">Немає</span>
									)}
								</Cell>
								<Cell width={columns[6].width}>{product.places?.[0]}</Cell>
								<Cell width={columns[7].width}>
									{product.places?.[1]}
									<Show
										when={
											product.places?.[1]?.length !== 0 &&
											product.places?.[2]?.length !== 0
										}
									>
										<br />
									</Show>
									{product.places?.[2]}
								</Cell>
							</div>
						))}
					{items.length > 100 ? (
						<div className="h-24 flex items-center justify-center text-3xl">
							Запит дуже неточний
						</div>
					) : null}
				</div>
			</div>
			<Sidebar product={selectedProduct} />
		</div>
	);
}

type CellProps = {
	children: ReactNode;
	width: string;
	style?: CSSProperties;
	className?: string;
};

function Cell({ children, width, style, className }: CellProps) {
	return (
		<div
			className={`${cellStyles} ${className} ${width.includes("%") ? "shrink" : "shrink-0"}`}
			style={{ width: width, ...style }}
		>
			{children}
		</div>
	);
}

type SidebarProps = {
	product?: FTSProduct;
};

function Sidebar({ product }: SidebarProps) {
	const serverUrl = useConfig((s) => s.server_url);

	const [isSidebarOpen, setIsSidebarOpen] = useState(true);

	const { data: productPhotos } = useSWR(
		product && isSidebarOpen ? ["product-photos", product.id] : null,
		() => Product.getPhotos(product?.id as any),
	);

	return (
		<div
			className={`${isSidebarOpen ? "w-96 p-2" : "py-2 w-6"} h-full overflow-y-auto flex flex-col rounded-2xl ml-2 relative duration-500`}
		>
			<div className="flex justify-end">
				<button>
					{isSidebarOpen ? (
						<PanelRightClose onClick={() => setIsSidebarOpen(false)} />
					) : (
						<PanelRightOpen onClick={() => setIsSidebarOpen(true)} />
					)}
				</button>
			</div>
			<div>
				{productPhotos?.map((photo, i) => (
					<img
						key={product?.id + "_photo_" + i}
						className="mt-1 rounded-lg"
						src={`${serverUrl}/api/get-photo.php?photo=${encodeURIComponent(Base64.encode(photo))}`}
					/>
				))}
			</div>
		</div>
	);
}
