import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import { BarcodeDialog } from "./barcode-dialog-state";
import { useCartStore } from "../../../stores/cart-store";
import { barcodeApi, type BarcodeLookupResult } from "../../../api/barcode";
import { X } from "lucide-react";
import { useConfig } from "../../../stores/config-store";
import { Spinner } from "../../spinner";

type BarcodeProduct = NonNullable<BarcodeLookupResult["product"]>;

type BarcodeLookup =
	| { barcode: string; status: "loading" }
	| { barcode: string; status: "notFound" }
	| { barcode: string; status: "found"; product: BarcodeProduct };

/** How long a found product stays on screen before the dialog closes itself. */
const AUTO_CLOSE_MS = 1000;

export function BarcodeDialogPortal() {
	const serverUrl = useConfig((s) => s.server_url);
	const { addToCart } = useCartStore();

	const [open, setOpen] = useState(false);
	const [lookup, setLookup] = useState<BarcodeLookup | null>(null);

	// Number of the latest scan, so that the answer of a scan which was
	// replaced by a newer one is ignored.
	const latestScanRef = useRef(0);
	const closeTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

	useEffect(() => {
		// Every scan runs its own lookup and adds the product exactly once,
		// when the answer arrives. The cart is never changed by anything else
		// (a refetch, a re-render), only by a scan.
		BarcodeDialog.register(
			async (barcode) => {
				const scanNumber = ++latestScanRef.current;
				clearTimeout(closeTimerRef.current);
				setOpen(true);
				setLookup({ barcode, status: "loading" });

				// fetcher never throws: on a failed request the result is undefined.
				const result = await barcodeApi.getProductByBarcode(barcode);
				if (scanNumber !== latestScanRef.current) {
					return;
				}

				if (!result?.product) {
					setLookup({ barcode, status: "notFound" });
					return;
				}

				setLookup({ barcode, status: "found", product: result.product });
				addToCart({
					...result.product,
					quantity: 1,
					description: "",
					needToSell: false,
					foundBy: "",
				});
				closeTimerRef.current = setTimeout(() => setOpen(false), AUTO_CLOSE_MS);
			},
			() => {
				clearTimeout(closeTimerRef.current);
				setOpen(false);
			},
		);
		return () => clearTimeout(closeTimerRef.current);
	}, [addToCart]);

	const product = lookup?.status === "found" ? lookup.product : null;

	return (
		<Dialog.Root open={open} onOpenChange={setOpen}>
			<Dialog.Overlay className="fixed inset-0 bg-black bg-opacity-60 z-10" />
			<Dialog.Content className="fixed z-20 w-2/6 h-3/6 bg-white shadow-lg top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2 p-4 rounded-3xl flex flex-col">
				<Dialog.Close asChild>
					<button className="absolute right-5 top-5">
						<X />
					</button>
				</Dialog.Close>
				{lookup?.status === "loading" ? (
					<div className="absolute w-full h-full bg-white top-0 start-0 rounded-3xl flex items-center justify-center">
						<Spinner size={60} />
					</div>
				) : null}
				<Dialog.Title className="text-2xl pb-1 font-medium">
					{lookup?.status === "notFound"
						? `Не знайдено товар за штрихкодом ${lookup.barcode}`
						: product?.name}
				</Dialog.Title>
				{product?.photoUrl?.length ? (
					<img
						className="h-full object-contain rounded-3xl py-1"
						src={`${serverUrl}/api/get-photo.php?photo=${product.photoUrl}`}
					/>
				) : null}
				{product ? (
					<>
						<span>Артикул: {product.article}</span>
						<span className="text-xl">
							Ціна: <b>{product.price}</b>₴
						</span>
					</>
				) : null}
			</Dialog.Content>
		</Dialog.Root>
	);
}
