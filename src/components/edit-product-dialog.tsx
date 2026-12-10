import { useState } from "react";
import useSWRMutation from "swr/mutation";
import * as Dialog from "@radix-ui/react-dialog";
import { Pencil, X } from "lucide-react";

import { Spinner } from "./spinner";
import { fetcher } from "../utils/fetcher";
import { StoragePlaceSelectorDialog } from "./storage-place-selector-dialog";

const EMPTY_REF = "00000000-0000-0000-0000-000000000000";

export type EditableProduct = {
	ref: string;
	stock: number;
	name: string;
	id: string;
	place1: string;
	place2: string;
	place3: string;
	suggestion?: "keep" | "move-further" | "move-closer";
};

export function EditProductDialog({ product }: { product: EditableProduct }) {
	const [newProduct, setNewProduct] = useState({ ...product });
	const {
		trigger: updateProduct,
		isMutating,
		error,
	} = useSWRMutation(["update-product", product.id], () =>
		fetcher<{ "odata.error": any } | { "odata.metadata": string }>({
			method: "PATCH",
			url: `/shop/odata/standard.odata/Catalog_Номенклатура(guid'${product.ref}')?$format=json`,
			body: {
				МестоХранения_Key: newProduct.place1,
				МестоХранения1_Key: newProduct.place2,
				МестоХранения2_Key: newProduct.place3,
			},
		}).then((r) => {
			if ("odata.error" in r) {
				throw new Error("Something went wrong...");
			}
		}),
	);
	function clearPlace(place: "place1" | "place2" | "place3") {
		if (confirm(`Дійсно очистити ${place}`)) {
			setNewProduct((p) => ({ ...p, [place]: EMPTY_REF }));
			console.log(newProduct);
		}
	}

	return (
		<Dialog.Root>
			<Dialog.Trigger className="size-10 bg-gray-50 border rounded-lg flex items-center justify-center">
				<Pencil className="size-4" />
			</Dialog.Trigger>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 bg-black bg-opacity-25" />
				<Dialog.Content className="fixed w-11/12 lg:w-2/6 h-96 bg-white shadow-lg top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2 pt-5 pb-4 px-4 rounded-lg flex flex-col">
					<span>{newProduct.id}</span>
					<Dialog.Title className="font-semibold mb-4">
						{newProduct.name}
					</Dialog.Title>
					<div className="flex flex-col grow gap-2">
						<div className="flex text-lg gap-3 items-center">
							<span>Місце 1:</span>
							<StoragePlaceSelectorDialog
								title="Місце 1"
								setPlace={(place) =>
									setNewProduct((p) => ({ ...p, place1: place }))
								}
								place={newProduct.place1}
							/>
							<button onClick={() => clearPlace("place1")}>
								<X className="size-5" />
							</button>
						</div>
						<div className="flex text-lg gap-3 items-center">
							<span>Місце 2:</span>
							<StoragePlaceSelectorDialog
								title="Місце 2"
								setPlace={(place) =>
									setNewProduct((p) => ({ ...p, place2: place }))
								}
								place={newProduct.place2}
							/>
							<button onClick={() => clearPlace("place2")}>
								<X className="size-5" />
							</button>
						</div>
						<div className="flex text-lg gap-3 items-center">
							<span>Місце 3:</span>
							<StoragePlaceSelectorDialog
								title="Місце 3"
								setPlace={(place) =>
									setNewProduct((p) => ({ ...p, place3: place }))
								}
								place={newProduct.place3}
							/>
							<button onClick={() => clearPlace("place3")}>
								<X className="size-5" />
							</button>
						</div>
					</div>
					<div className="h-10 text-red-600">{error && "Помилка"}</div>
					<div>
						<button
							onClick={() => updateProduct()}
							disabled={isMutating}
							className="bg-green-500 active:bg-green-600 disabled:opacity-80 w-full rounded-lg py-3 font-semibold flex items-center justify-center duration-150"
						>
							<Spinner
								size={24}
								className={
									isMutating ? "" : "opacity-0 size-0 absolute duration-150"
								}
							/>
							<span
								className={
									isMutating ? "opacity-0 size-0 absolute" : "duration-150"
								}
							>
								Зберегти
							</span>
						</button>
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
