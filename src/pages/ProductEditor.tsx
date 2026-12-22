import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import * as Dialog from "@radix-ui/react-dialog";
import { FormEvent, useMemo, useState } from "react";
import { ChevronLeft, CircleOff, Folder, MapPin, Search } from "lucide-react";
import { useDebounce } from "@uidotdev/usehooks";
import { toast } from "sonner";

import { Spinner } from "../components/spinner";
import { EditProductDialog } from "../components/edit-product-dialog";

import { fetcher } from "../utils/fetcher";
import { getOdataValue } from "../utils/odata";
import {
	getBarcodeProductLinks,
	StorageCell,
	useStorageCells,
} from "../api/odata";
import { getStorageCellCode } from "../utils/getStorageCellCode";
import { filterProducts } from "../utils/filterProducts";
import { Product } from "../types/product";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner";
import { getShortcutsLayer } from "../utils/getShortcutsLayer";

const EMPTY_REF = "00000000-0000-0000-0000-000000000000";

type ODataProduct = {
	Ref_Key: string;
	Code: string;
	Description: string;
	Артикул: string;
	МестоХранения_Key: string;
	МестоХранения1_Key: string;
	МестоХранения2_Key: string;
};

async function fetchProductByRef(ref: string) {
	const r = await fetcher<any>({
		url: `/shop/odata/standard.odata/Catalog_Номенклатура?$format=json&$select=Ref_Key,Code,Description,Артикул,МестоХранения_Key,МестоХранения1_Key,МестоХранения2_Key&$filter=Ref_Key eq guid'${ref}'`,
		method: "GET",
	});
	const value = getOdataValue<ODataProduct[]>(r);
	return value[0] ?? null;
}

async function patchProductPlaces(
	ref: string,
	places: { place1: string; place2: string; place3: string },
) {
	const r = await fetcher<
		{ "odata.error": any } | { "odata.metadata": string }
	>({
		method: "PATCH",
		url: `/shop/odata/standard.odata/Catalog_Номенклатура(guid'${ref}')?$format=json`,
		body: {
			МестоХранения_Key: places.place1,
			МестоХранения1_Key: places.place2,
			МестоХранения2_Key: places.place3,
		},
	});
	if ("odata.error" in r) {
		throw new Error("Something went wrong...");
	}
}

function toChosenProduct(product: ODataProduct) {
	return {
		ref: product.Ref_Key,
		code: product.Code,
		name: product.Description,
		place1: product.МестоХранения_Key,
		place2: product.МестоХранения1_Key,
		place3: product.МестоХранения2_Key,
	};
}

type Mode = "product" | "place";

export default function ProductEditor() {
	const [mode, setMode] = useState<Mode>("product");

	return (
		<main className="p-4 flex flex-col gap-4">
			<div className="flex gap-2">
				<button
					className={`rounded-lg px-4 py-2 border font-semibold ${mode === "product" ? "bg-sky-400 text-white" : "bg-gray-50"}`}
					onClick={() => setMode("product")}
				>
					Пошук товару
				</button>
				<button
					className={`rounded-lg px-4 py-2 border font-semibold ${mode === "place" ? "bg-sky-400 text-white" : "bg-gray-50"}`}
					onClick={() => setMode("place")}
				>
					Місце зберігання
				</button>
			</div>
			{mode === "product" ? <ProductSearchMode /> : <PlaceSearchMode />}
		</main>
	);
}

function ProductSearchMode() {
	const [query, setQuery] = useState("");

	const debouncedQuery = useDebounce(query, 400);

	const { data: product, isLoading: isLoadingProduct } = useSWR(
		debouncedQuery.length ? `odata/catalog/products/${debouncedQuery}` : null,
		() =>
			fetcher<any>({
				url: `/shop/odata/standard.odata/Catalog_Номенклатура?$format=json&$select=Ref_Key,Code,Description,Артикул,МестоХранения_Key,МестоХранения1_Key,МестоХранения2_Key&$filter=КодДляПоиска eq '${debouncedQuery}'`,
				method: "GET",
			})
				.then((r) => getOdataValue<ODataProduct[]>(r))
				.then((r) => r[0]),
	);

	const { data: storageCells } = useStorageCells();

	function onSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const formData = new FormData(e.currentTarget);
		const formQuery = formData.get("query")?.toString();
		if (formQuery) {
			setQuery(formQuery);
		}
	}

	useBarcodeScanner({
		onScanEnd: async (barcode) => {
			if (getShortcutsLayer() === "popup") {
				return;
			}

			const links = await getBarcodeProductLinks(barcode);
			if (!links.length) {
				toast.error("no product for this barcode");
				return;
			}
			const products = await fetcher<{ value: [{ КодДляПоиска: string }] }>({
				method: "GET",
				url: `/shop/odata/standard.odata/Catalog_Номенклатура?$format=json&$filter=Ref_Key eq guid'${links[0].Номенклатура_Key}'`,
			});

			if (!products.value || !products.value.length) {
				toast.error("cant fetch product");
				return;
			}
			setQuery(products.value[0].КодДляПоиска);
		},
	});

	return (
		<div className="flex flex-col gap-2">
			<form onSubmit={onSubmit} className="w-full flex gap-2">
				<input
					name="query"
					placeholder="Код"
					type="number"
					className="w-full px-3 py-2 rounded-lg border"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
				/>
				<button className="bg-sky-400 size-10 flex items-center justify-center rounded-lg shrink-0">
					<Search className="size-6" />
				</button>
			</form>
			{isLoadingProduct ? <Spinner size={40} /> : null}
			{product ? (
				<div>
					<div>Артикул: {product.Артикул}</div>
					<div>Name: {product.Description}</div>
					<div>
						Place1:
						{getStorageCellCode(storageCells, product.МестоХранения_Key)}
					</div>
					<div>
						Place2:
						{getStorageCellCode(storageCells, product.МестоХранения1_Key)}
					</div>
					<div>
						Place3:
						{getStorageCellCode(storageCells, product.МестоХранения2_Key)}
					</div>
					<div className="flex justify-end">
						<EditProductDialog
							product={{
								ref: product.Ref_Key,
								name: product.Description,
								id: product.Code,
								place1: product.МестоХранения_Key,
								place2: product.МестоХранения1_Key,
								place3: product.МестоХранения2_Key,
								stock: 1,
							}}
						/>
					</div>
				</div>
			) : null}
		</div>
	);
}

type ChosenProduct = {
	ref: string;
	code: string;
	name: string;
	place1: string;
	place2: string;
	place3: string;
};

type AddedProduct = {
	code: string;
	name: string;
	slot: number;
};

function PlaceSearchMode() {
	const { data: storageCells, isLoading: isLoadingCells } = useStorageCells();
	const {
		data: products,
		isLoading: isLoadingProducts,
		mutate: mutateProducts,
	} = useSWR("/app/product", () =>
		fetcher<Product[]>({
			url: "/shop/hs/app/product/",
			method: "GET",
		}),
	);

	const [placeQuery, setPlaceQuery] = useState("");
	const debouncedPlaceQuery = useDebounce(placeQuery, 300);
	const [placePath, setPlacePath] = useState<string[]>([EMPTY_REF]);
	const [selectedPlace, setSelectedPlace] = useState<StorageCell | null>(null);

	const [productQuery, setProductQuery] = useState("");
	const debouncedProductQuery = useDebounce(productQuery, 300);
	const [chosenProduct, setChosenProduct] = useState<ChosenProduct | null>(
		null,
	);
	const [isFetchingProduct, setIsFetchingProduct] = useState(false);
	const [added, setAdded] = useState<AddedProduct[]>([]);

	const { trigger: addProductToPlace, isMutating: isAdding } = useSWRMutation(
		"product-editor/add-to-place",
		(_key, { arg }: { arg: ChosenProduct }) =>
			patchProductPlaces(arg.ref, {
				place1: arg.place1,
				place2: arg.place2,
				place3: arg.place3,
			}),
	);

	const lowerPlaceQuery = debouncedPlaceQuery.trim().toLowerCase();
	const filteredPlaces = (storageCells ?? [])
		.filter((el) =>
			lowerPlaceQuery.length
				? el.Code.toLowerCase().includes(lowerPlaceQuery) ||
					el.Description.toLowerCase().includes(lowerPlaceQuery)
				: el.Parent_Key === placePath[0],
		)
		.sort((a, b) => a.Code.localeCompare(b.Code))
		.slice(0, 100);

	const trimmedProductQuery = debouncedProductQuery.trim();
	const filteredProducts = trimmedProductQuery.length
		? (products ?? [])
				.filter((el) => filterProducts(el, trimmedProductQuery, false, true))
				.slice(0, 50)
		: [];

	const productsInPlace = useMemo(() => {
		if (!selectedPlace || !products) {
			return [];
		}
		const GUID_RE =
			/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
		const targetCode = selectedPlace.Code.trim().toLowerCase();

		return (products ?? [])
			.map((p) => {
				const slots: { value: string; slot: number }[] = [
					{ value: p.place1 ?? "", slot: 1 },
					{ value: p.place2 ?? "", slot: 2 },
					{ value: p.place3 ?? "", slot: 3 },
				];
				const matchedSlots = slots
					.filter((s) => {
						const v = (s.value ?? "").trim();
						if (!v || v === EMPTY_REF) {
							return false;
						}
						if (v === selectedPlace.Ref_Key) {
							return true;
						}
						if (GUID_RE.test(v)) {
							const code = getStorageCellCode(storageCells, v);
							return !!code && code.trim().toLowerCase() === targetCode;
						}
						return v.trim().toLowerCase() === targetCode;
					})
					.map((s) => s.slot);
				return matchedSlots.length ? { product: p, slots: matchedSlots } : null;
			})
			.filter((el): el is { product: Product; slots: number[] } => el !== null);
	}, [products, selectedPlace, storageCells]);

	async function onProductPick(p: Product) {
		setIsFetchingProduct(true);
		const odataProduct = await fetchProductByRef(p.ref);
		setIsFetchingProduct(false);

		if (!odataProduct) {
			toast.error("cant fetch product");
			return;
		}
		setChosenProduct(toChosenProduct(odataProduct));
	}

	async function onSlotPick(slot: "place1" | "place2" | "place3") {
		if (!chosenProduct || !selectedPlace) {
			return;
		}

		const slotNumber = slot === "place1" ? 1 : slot === "place2" ? 2 : 3;

		if (chosenProduct[slot] === selectedPlace.Ref_Key) {
			toast.info(`Товар вже на місці ${slotNumber}`);
			return;
		}

		if (chosenProduct[slot] !== EMPTY_REF) {
			const currentCode = getStorageCellCode(storageCells, chosenProduct[slot]);
			if (!confirm(`Місце ${slotNumber} зайняте (${currentCode}). Замінити?`)) {
				return;
			}
		}

		const newProduct: ChosenProduct = {
			...chosenProduct,
			[slot]: selectedPlace.Ref_Key,
		};

		try {
			await addProductToPlace(newProduct);
			toast.success(
				`${newProduct.code} → ${selectedPlace.Code} (місце ${slotNumber})`,
			);
			setAdded((prev) => [
				{ code: newProduct.code, name: newProduct.name, slot: slotNumber },
				...prev,
			]);
			setChosenProduct(null);
			mutateProducts();
		} catch {
			toast.error("Помилка збереження");
		}
	}

	useBarcodeScanner({
		onScanEnd: async (barcode) => {
			if (getShortcutsLayer() === "popup") {
				return;
			}

			if (barcode.startsWith("0_")) {
				const placeId =
					barcode.split("_").length === 3 ? barcode.slice(5) : barcode.slice(2);
				const place = storageCells?.find((c) => c.Номер === placeId);
				if (!place) {
					toast.error("Не знайдено місце про штрихкоду");
					return;
				}
				setSelectedPlace(place);
				toast.success("Місце обрано");
				return;
			}

			if (!selectedPlace && !barcode.startsWith("0_")) {
				toast.error("Спочатку оберіть місце зберігання");
				return;
			}

			const links = await getBarcodeProductLinks(barcode);
			if (!links.length) {
				toast.error("no product for this barcode");
				return;
			}

			setIsFetchingProduct(true);
			const odataProduct = await fetchProductByRef(links[0].Номенклатура_Key);
			setIsFetchingProduct(false);

			if (!odataProduct) {
				toast.error("cant fetch product");
				return;
			}
			setChosenProduct(toChosenProduct(odataProduct));
		},
	});

	return (
		<div className="flex flex-col gap-4">
			{!selectedPlace ? (
				<div className="flex flex-col gap-2">
					<input
						placeholder="Пошук місця (код або назва)"
						className="w-full px-3 py-2 rounded-lg border"
						value={placeQuery}
						onChange={(e) => setPlaceQuery(e.target.value)}
					/>
					{!lowerPlaceQuery.length ? (
						<div className="h-8">
							{placePath.length > 1 ? (
								<button
									className="flex"
									onClick={() => setPlacePath((p) => p.slice(1))}
								>
									<ChevronLeft className="size-5" /> Назад
								</button>
							) : null}
						</div>
					) : null}
					<div className="flex flex-col max-h-72 overflow-y-auto border rounded-lg">
						{isLoadingCells ? <span className="p-2">Loading...</span> : null}
						{filteredPlaces.map((item) => (
							<button
								key={item.Ref_Key}
								className="flex items-center gap-2 border-b last:border-b-0 py-2 px-2 text-start"
								onClick={() => {
									if (item.IsFolder) {
										setPlaceQuery("");
										setPlacePath((p) => [item.Ref_Key, ...p]);
										return;
									}
									setSelectedPlace(item);
									setAdded([]);
									setProductQuery("");
								}}
							>
								{item.IsFolder ? (
									<Folder className="size-4 text-gray-600" />
								) : null}
								{item.DeletionMark ? (
									<CircleOff className="size-4 text-red-600" />
								) : null}
								<span>{item.Code}</span>
							</button>
						))}
						{!isLoadingCells && !filteredPlaces.length ? (
							<span className="p-2 text-sm text-gray-600">Пусто</span>
						) : null}
					</div>
				</div>
			) : (
				<>
					<div className="border rounded-lg p-3 flex items-center gap-3">
						<MapPin className="size-5 text-sky-600" />
						<div className="grow">
							<div className="font-semibold">{selectedPlace.Code}</div>
						</div>
						<button
							className="bg-gray-50 border rounded-lg px-3 py-2 font-semibold"
							onClick={() => {
								setSelectedPlace(null);
								setAdded([]);
								setProductQuery("");
							}}
						>
							Змінити
						</button>
					</div>

					<div className="flex flex-col gap-1 border rounded-lg p-3">
						<span className="font-semibold">
							Товари на місці ({productsInPlace.length})
						</span>
						{isLoadingProducts ? (
							<span className="text-sm text-gray-600">Завантаження...</span>
						) : productsInPlace.length ? (
							<div className="flex flex-col max-h-72 overflow-y-auto">
								{productsInPlace.map(({ product: p, slots }) => (
									<button
										key={p.ref}
										className="flex items-center gap-2 border-b last:border-b-0 py-2 px-1 text-start"
										onClick={() => onProductPick(p)}
									>
										<span>{p.code}</span>
										<span className="grow text-start truncate">{p.name}</span>
										<span className="text-gray-600 text-sm shrink-0">
											Місце {slots.join(", ")}
											{p.quantity ? ` · ${p.quantity}` : ""}
										</span>
									</button>
								))}
							</div>
						) : (
							<span className="text-sm text-gray-600">
								Немає товарів на цьому місці
							</span>
						)}
					</div>

					<div className="flex flex-col gap-2">
						<div className="flex items-center gap-2">
							<input
								placeholder="Код або назва товару"
								className="w-full px-3 py-2 rounded-lg border"
								value={productQuery}
								onChange={(e) => setProductQuery(e.target.value)}
							/>
							{isFetchingProduct ? <Spinner size={24} /> : null}
						</div>
						<span className="text-sm text-gray-600">
							або скануйте штрихкод товару
						</span>
						<div className="flex flex-col">
							{filteredProducts.map((p) => (
								<button
									key={p.searchCode}
									className="flex items-center gap-2 border-b py-2 px-2 text-start"
									onClick={() => onProductPick(p)}
								>
									<span>{p.code}</span>
									<span className="grow text-start truncate">{p.name}</span>
									<span className="text-gray-600">{p.brand}</span>
								</button>
							))}
						</div>
					</div>

					{added.length ? (
						<div className="flex flex-col gap-1">
							<span className="font-semibold">
								Додані товари ({added.length})
							</span>
							{added.map((el, i) => (
								<div
									key={el.code + el.slot + i}
									className="flex gap-2 border-b py-2 px-2"
								>
									<span>{el.code}</span>
									<span className="grow text-start truncate">{el.name}</span>
									<span className="text-gray-600">Місце {el.slot}</span>
								</div>
							))}
						</div>
					) : null}
				</>
			)}

			<Dialog.Root
				open={!!chosenProduct}
				onOpenChange={(open) => !open && setChosenProduct(null)}
			>
				<Dialog.Portal>
					<Dialog.Overlay className="fixed inset-0 bg-black bg-opacity-25" />
					<Dialog.Content className="fixed w-11/12 lg:w-2/6 bg-white shadow-lg top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2 pt-5 pb-4 px-4 rounded-lg flex flex-col">
						{chosenProduct ? (
							<>
								<span>{chosenProduct.code}</span>
								<Dialog.Title className="font-semibold mb-4">
									{chosenProduct.name}
								</Dialog.Title>
								<span className="mb-2">
									Додати до {selectedPlace?.Code} як:
								</span>
								<div className="flex flex-col gap-2">
									{(["place1", "place2", "place3"] as const).map((slot, i) => {
										const slotNumber = i + 1;
										const currentCode = getStorageCellCode(
											storageCells,
											chosenProduct[slot],
										);
										const isHere =
											chosenProduct[slot] === selectedPlace?.Ref_Key;

										return (
											<button
												key={slot}
												disabled={isAdding}
												className={`rounded-lg py-3 px-3 border flex flex-col items-start font-semibold ${isHere ? "bg-gray-100 text-gray-400" : "bg-gray-50 active:bg-gray-100"}`}
												onClick={() => onSlotPick(slot)}
											>
												<span>Місце {slotNumber}</span>
												<span className="text-sm font-normal text-gray-600">
													{isHere
														? "вже тут"
														: currentCode
															? `зараз: ${currentCode}`
															: "пусто"}
												</span>
											</button>
										);
									})}
								</div>
							</>
						) : null}
						<button
							className="bg-gray-200 active:bg-gray-300 w-full rounded-lg py-3 font-semibold mt-4"
							onClick={() => setChosenProduct(null)}
						>
							Скасувати
						</button>
					</Dialog.Content>
				</Dialog.Portal>
			</Dialog.Root>
		</div>
	);
}
