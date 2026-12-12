import useSWR from "swr";
import { Link, useLocation, useParams } from "wouter";
import { House, ReceiptText } from "lucide-react";
import { useHotkey } from "@tanstack/react-hotkeys";

import SearchForm from "./search-form";
import CommentPopup from "../comment-popup";
import { CatalogDialog } from "./catalog-dialog";
import SearchHistoryPopup from "../search-history-popup";
import { getPageColor } from "../../utils/getPageColor";
import { ClientSelector } from "./client-selector";

import { useSearch } from "../../hooks/useSearch";

import { Pos } from "../../api/pos";
import { client } from "../../api/client";

import { useCartStore } from "../../stores/cart-store";
import { OrderDialog } from "../order-dialog";
import { toast } from "sonner";
import { getShortcutsLayer } from "../../utils/getShortcutsLayer";

export default function Header() {
	const { partnerId, type } = useParams();
	const { cartProducts, clearCart } = useCartStore();
	const { setQuery, clearData } = useSearch({});
	const [_, navigate] = useLocation();

	const { data: agentAndPartner } = useSWR(partnerId ? "clients/" : null, () =>
		client.getOne(partnerId || ""),
	);
	const { data: documentSum } = useSWR(
		partnerId ? `document-sum/${type}/${partnerId}` : null,
		() =>
			type === "sell" ? Pos.getSellSum(partnerId || "") : Pos.getReturnSum(),
	);

	async function saveCart() {
		if (!cartProducts.length) {
			return;
		}

		if (!confirm("Дійсно перенести?")) {
			return;
		}

		if (!agentAndPartner) {
			alert("Помилка");
			return;
		}
		const agentName = agentAndPartner?.agentName;

		if (!agentName) {
			console.error("no agentName");
			return;
		}

		if (!partnerId) {
			console.error("no partnerId");
			return;
		}

		const sellFunction = Pos.sellProductsV2;

		const saveFunction = type === "sell" ? sellFunction : Pos.returnProducts;
		if (await saveFunction({ agentName, partnerId, products: cartProducts })) {
			clearCart();
			setQuery("");
			clearData();
			toast.success("Успішно! Збережено.");
		} else {
			alert("Не вдалося перенести!");
		}
	}

	useHotkey("F9", () => {
		if (getShortcutsLayer() !== "page") {
			return;
		}

		saveCart();
	});

	return (
		<header
			className={`w-full gap-2 p-2 h-38 flex ${getPageColor(partnerId, type) || "bg-slate-100"}`}
		>
			<div className="flex flex-col gap-3">
				<div className="flex gap-2">
					<Link
						to="/"
						className="px-4 py-2 rounded-2xl bg-slate-200 hover:shadow-md flex items-center justify-center gap-2"
					>
						<House />
						Головна
					</Link>
					<Link
						to="/stats"
						className="px-4 py-2 rounded-2xl bg-slate-200 hover:shadow-md flex items-center justify-center gap-2"
					>
						<ReceiptText />
						Статистика
					</Link>
					<SearchHistoryPopup />
					<CatalogDialog />
				</div>
				<div className="pt-2">
					<SearchForm />
				</div>
			</div>
			<div className="flex flex-col items-end grow">
				<div className="w-full flex justify-end gap-3">
					<OrderDialog />
					<CommentPopup partnerId={partnerId || ""} buttonText="Коментар" />
					<div className="text-xl flex flex-col items-end">
						<div className="flex gap-1">
							<select
								value={type}
								onChange={() =>
									navigate(
										`/pos/УТ-00000002/${type === "sell" ? "return" : "sell"}`,
									)
								}
								className="text-xl px-4 py-2 rounded-2xl text-[#443E52] bg-[#E8DEF8] hover:bg-[#DBD2EB] cursor-pointer"
							>
								<option value="sell">Продаж</option>
								<option value="return">Повернення</option>
							</select>
							<div
								className={`flex items-center gap-2 ${type === "return" ? "opacity-0 pointer-events-none" : ""}`}
							>
								<ClientSelector partnerId={partnerId} />
							</div>
						</div>
						<span className="py-1 group">
							Сума
							<span className="pl-4 opacity-0 group-hover:opacity-100 inline-block min-w-24 text-end">
								{documentSum}
							</span>
							₴
						</span>
					</div>
				</div>
				<div>
					<button
						onMouseDown={saveCart}
						disabled={!cartProducts.length}
						className="bg-green-400 disabled:bg-slate-200 hover:bg-green-300 px-5 py-3 rounded-2xl shadow-lg text-slate-900 font-medium"
					>
						{type === "sell" ? "Перенести в документ" : "Повернути"}
					</button>
				</div>
			</div>
		</header>
	);
}
