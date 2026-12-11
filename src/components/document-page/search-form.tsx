import { FormEvent, useEffect, useRef, useState } from "react";
import { useSearch } from "../../hooks/useSearch";
import { LoaderCircle, Search } from "lucide-react";
import { useHotkey } from "@tanstack/react-hotkeys";

export default function SearchForm() {
	const [exactSearch, setExactSearch] = useState(false);
	const [onlyInStock, setOnlyInStock] = useState(false);
	//@TODO виправити пошук по тільки наявним
	const {
		setQuery,
		query,
		isLoading: isLoadingProducts,
		isValidating: isValidatingProducts,
		search,
		history,
	} = useSearch({
		exact: exactSearch,
	});

	async function filterProducts(e: FormEvent) {
		e.preventDefault();
		search();
	}
	useEffect(() => {
		if (!query) {
			return;
		}
		search();
	}, [onlyInStock, exactSearch]);

	const inputRef = useRef<HTMLInputElement>(null);

	useHotkey("F2", () => {
		inputRef.current?.focus();
	});

	useEffect(() => {
		function listener(e: KeyboardEvent) {
			if (e.key === "Escape" && e.target === inputRef.current) {
				inputRef.current?.blur();
			}
		}
		document.addEventListener("keydown", listener);
		return () => document.removeEventListener("keydown", listener);
	}, []);

	const isLoading = isValidatingProducts || isLoadingProducts;
	const disableForm = isLoading || !query;

	return (
		<form className="flex flex-col" onSubmit={filterProducts}>
			<div className="flex w-full">
				<input
					className="border-2 w-96 h-10 rounded-2xl px-2"
					value={query}
					onChange={({ target }) => setQuery(target.value)}
					ref={inputRef}
				/>
				<button
					disabled={disableForm}
					className="ml-1 mr-2 h-10 px-3 rounded-2xl bg-primary text-white hover:bg-primary-hover disabled:opacity-50"
				>
					<LoaderCircle
						className={`animate-spin duration-75 transition-opacity ${isLoading ? "opacity-100" : "opacity-0 size-0 absolute"}`}
					/>
					<Search
						className={`duration-75 transition-opacity ${isLoading ? "opacity-0 size-0 absolute" : "opacity-100"}`}
					/>
				</button>
				<label className="shrink-0 flex gap-2 items-center h-10 mr-2">
					<input
						type="checkbox"
						checked={exactSearch}
						onChange={() => setExactSearch(!exactSearch)}
						disabled={isValidatingProducts || isLoadingProducts}
					/>
					точний збіг
				</label>
				{/*<label className="shrink-0 flex gap-2 items-center h-10 mr-2">
					<input
						type="checkbox"
						checked={onlyInStock}
						onChange={() => setOnlyInStock(!onlyInStock)}
						disabled={isValidatingProducts || isLoadingProducts}
					/>
					тільки наявність
				</label>*/}
			</div>
			<div className="flex w-full mt-2 overflow-y-auto gap-1">
				{history.slice(0, 5).map((item, i) => (
					<button
						key={i + item}
						className="max-w-44 text-start overflow-y-hidden border-2 px-1 py-1 rounded-3xl hover:bg-secondary-hover"
						onClick={() => setQuery(item)}
					>
						<span className="line-clamp-1">{item}</span>
					</button>
				))}
			</div>
		</form>
	);
}
