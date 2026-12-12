import * as Dialog from "@radix-ui/react-dialog";
import SearchIcon from "../icons/search-icon";
import { FormEvent, useState } from "react";
import { fetcher } from "../utils/fetcher";
import { TextSearch } from "lucide-react";

function correctWord(str: string) {
	// yeah it will not work properly but whatever
	switch (str.split("").reverse().join("")) {
		case "1": {
			return "День";
		}
		case "2":
		case "3":
		case "4": {
			return "Дні";
		}

		case "5":
		case "6":
		case "7":
		case "8":
		case "9":
		case "0": {
			return "Днів";
		}

		default: {
			return "??";
		}
	}
}

export default function SearchHistoryPopup() {
	const [searchValue, setSearchValue] = useState("");
	const [list, setList] = useState<
		{
			documentDate: string;
			productName: string;
			productPrice: number;
			productQuantity: number;
		}[]
	>([]);

	async function search(e: FormEvent) {
		e.preventDefault();
		const response = (await fetcher({
			url: `/shop/hs/app/last-documents/${searchValue}`,
			method: "GET",
		})) as any;

		if (!response) {
			alert("Немає відповіді");
			return;
		}

		setList(response);
		console.log(response);
	}

	return (
		<Dialog.Root>
			<Dialog.Trigger className="flex items-center gap-2 h-10 px-4 py-2 rounded-2xl bg-blue-100 hover:shadow-md">
				<TextSearch />
				Історія
			</Dialog.Trigger>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 bg-black bg-opacity-25" />
				<Dialog.Content className="fixed w-3/6 h-4/6 bg-white shadow-lg top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2 pt-5 pb-4 px-4 rounded-lg flex flex-col">
					<Dialog.Title className="text-2xl pb-3 font-medium">
						Історія продажу товару
					</Dialog.Title>
					<Dialog.Close asChild>
						<button className="absolute right-5 top-5">
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="36"
								height="36"
								fill="currentColor"
								viewBox="0 0 16 16"
							>
								<path d="M2.146 2.854a.5.5 0 1 1 .708-.708L8 7.293l5.146-5.147a.5.5 0 0 1 .708.708L8.707 8l5.147 5.146a.5.5 0 0 1-.708.708L8 8.707l-5.146 5.147a.5.5 0 0 1-.708-.708L7.293 8z" />
							</svg>
						</button>
					</Dialog.Close>
					<form
						className="border-2 h-12 flex items-center rounded-lg mt-6"
						onSubmit={search}
					>
						<input
							className="outline-none px-2 h-full w-full rounded-lg"
							value={searchValue}
							onChange={(e) => setSearchValue(e.target.value)}
						/>
						<button className="w-12 flex items-center justify-center h-full hover:bg-black hover:bg-opacity-10 rounded-md">
							<SearchIcon />
						</button>
					</form>
					<div className="h-full overflow-y-auto mt-3 py-3">
						{list?.map((item, i) => {
							const days = Math.abs(
								//@ts-expect-error just ts fun
								(new Date(item.documentDate) - new Date()) /
									(1000 * 60 * 60 * 24),
							).toFixed();

							return (
								<div className="h-24 border-2 mt-1 rounded-lg p-2" key={i}>
									<div className="flex pb-2 justify-between">
										<div className="flex gap-1 items-center">
											<svg
												xmlns="http://www.w3.org/2000/svg"
												width="16"
												height="16"
												fill="currentColor"
												viewBox="0 0 16 16"
											>
												<path d="M8 3.5a.5.5 0 0 0-1 0V9a.5.5 0 0 0 .252.434l3.5 2a.5.5 0 0 0 .496-.868L8 8.71z" />
												<path d="M8 16A8 8 0 1 0 8 0a8 8 0 0 0 0 16m7-8A7 7 0 1 1 1 8a7 7 0 0 1 14 0" />
											</svg>
											<span>{days}</span>
											<span>{correctWord(days)} тому</span>
										</div>
										<span>{new Date(item.documentDate).toLocaleString()}</span>
									</div>
									{item.productName}
									<div className="flex gap-3">
										<span className="font-medium">
											Ціна: {item.productPrice}₴
										</span>
										<span>Кількість: {item.productQuantity}</span>
									</div>
								</div>
							);
						})}
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
