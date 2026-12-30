import { useMemo, useState } from "react";
import useSWR from "swr";
import QRCode from "react-qr-code";
import {
	ChevronDown,
	ChevronRight,
	Eraser,
	Folder,
	Printer,
	Search,
} from "lucide-react";

import { StoragePlace } from "../api/storage-place";
import { Code128Barcode } from "../components/code128-barcode";
import {
	MAX_LABEL_CM,
	MIN_LABEL_CM,
	type LabelCodeType,
	useStoragePlaceLabelsStore,
} from "../stores/storage-place-labels-store";
import {
	buildStoragePlaceTree,
	collectStoragePlaces,
	type StoragePlaceNode,
	filterStoragePlaceTree,
	storagePlaceKey,
} from "../utils/storagePlaceTree";

export default function StoragePlaceLabelsPage() {
	const { data: places, isLoading } = useSWR(
		"api/storage-places",
		StoragePlace.getList,
	);
	const codeType = useStoragePlaceLabelsStore((state) => state.codeType);
	const widthCm = useStoragePlaceLabelsStore((state) => state.widthCm);
	const heightCm = useStoragePlaceLabelsStore((state) => state.heightCm);
	const setCodeType = useStoragePlaceLabelsStore((state) => state.setCodeType);
	const setWidthCm = useStoragePlaceLabelsStore((state) => state.setWidthCm);
	const setHeightCm = useStoragePlaceLabelsStore((state) => state.setHeightCm);
	const skipNameParts = useStoragePlaceLabelsStore(
		(state) => state.skipNameParts,
	);
	const setSkipNameParts = useStoragePlaceLabelsStore(
		(state) => state.setSkipNameParts,
	);

	const [query, setQuery] = useState("");
	const [selected, setSelected] = useState<Record<string, boolean>>({});
	// Folders start collapsed and open on click
	const [expandedFolders, setExpandedFolders] = useState<
		Record<string, boolean>
	>({});

	const tree = useMemo(() => buildStoragePlaceTree(places ?? []), [places]);
	const visibleTree = useMemo(
		() => filterStoragePlaceTree(tree, query),
		[tree, query],
	);

	// Labels are printed in the same order as the tree
	const selectedPlaces = useMemo(
		() =>
			collectStoragePlaces(tree).filter(
				(place) => selected[storagePlaceKey(place)],
			),
		[tree, selected],
	);

	function togglePlace(key: string) {
		setSelected((prev) => ({ ...prev, [key]: !prev[key] }));
	}

	function selectVisible() {
		setSelected((prev) => {
			const next = { ...prev };
			for (const place of collectStoragePlaces(visibleTree)) {
				next[storagePlaceKey(place)] = true;
			}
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
						placeholder="Пошук місця"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</label>
				<button
					className="border-2 rounded-lg px-3 h-9 hover:bg-slate-100 disabled:opacity-40"
					onClick={selectVisible}
					disabled={!visibleTree.length}
				>
					Обрати всі
				</button>
				<div className="grow" />
				<input
					value={skipNameParts}
					onChange={(e) => setSkipNameParts(e.target.value)}
				/>
				<select
					className="border-2 rounded-lg px-2 h-9"
					aria-label="Тип коду"
					value={codeType}
					onChange={(e) => setCodeType(e.target.value as LabelCodeType)}
				>
					<option value="qr">QR-код</option>
					<option value="barcode">Штрих-код</option>
				</select>
				<label className="flex items-center gap-1 border-2 rounded-lg px-2 h-9">
					<span className="text-sm text-gray-600">Ширина</span>
					<SizeInput
						label="Ширина мітки в сантиметрах"
						value={widthCm}
						onChange={setWidthCm}
					/>
					<span className="text-sm text-gray-600">см</span>
				</label>
				<label className="flex items-center gap-1 border-2 rounded-lg px-2 h-9">
					<span className="text-sm text-gray-600">Висота</span>
					<SizeInput
						label="Висота мітки в сантиметрах"
						value={heightCm}
						onChange={setHeightCm}
					/>
					<span className="text-sm text-gray-600">см</span>
				</label>
				<span className="text-sm text-gray-600">
					{selectedPlaces.length} міток
				</span>
				<button
					className="border-2 rounded-lg px-3 h-9 flex items-center gap-1 hover:bg-slate-100 disabled:opacity-40"
					disabled={!selectedPlaces.length}
					onClick={() => setSelected({})}
				>
					<Eraser className="size-4" /> Очистити
				</button>
				<button
					className="border-2 rounded-lg px-3 h-9 bg-sky-600 text-white hover:bg-sky-500 flex items-center gap-1 disabled:opacity-40"
					disabled={!selectedPlaces.length}
					onClick={() => window.print()}
				>
					<Printer className="size-4" /> Друк
				</button>
			</div>

			<div className="flex grow min-h-0 flex-col lg:flex-row print:h-auto print:overflow-visible">
				<section className="print:hidden w-full lg:w-1/3 xl:w-1/4 overflow-y-auto p-2 lg:border-e-2 max-h-[45vh] lg:max-h-none">
					{isLoading ? (
						<div className="h-24 flex items-center justify-center text-gray-400">
							Завантаження місць...
						</div>
					) : null}
					{!isLoading && !visibleTree.length ? (
						<div className="h-32 flex items-center justify-center text-gray-400 text-center px-4">
							Місць не знайдено
						</div>
					) : null}
					{visibleTree.map((node) => (
						<PlaceTreeItem
							key={storagePlaceKey(node.place)}
							node={node}
							depth={0}
							selected={selected}
							expandedFolders={expandedFolders}
							forceExpanded={!!query.trim()}
							onTogglePlace={togglePlace}
							onToggleFolder={(key) =>
								setExpandedFolders((prev) => ({ ...prev, [key]: !prev[key] }))
							}
						/>
					))}
				</section>

				<section className="grow overflow-auto p-2 print:overflow-visible print:p-0">
					{!selectedPlaces.length ? (
						<div className="print:hidden h-64 flex items-center justify-center text-gray-400 text-xl text-center px-4">
							Оберіть місця для друку міток
						</div>
					) : null}
					<div
						className="grid gap-0.5 justify-items-start print:gap-0"
						style={{ gridTemplateColumns: `repeat(auto-fill, ${widthCm}cm)` }}
					>
						{selectedPlaces.map((place) => (
							<StoragePlaceLabel
								key={storagePlaceKey(place)}
								place={place}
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

type SizeInputProps = {
	label: string;
	value: number;
	onChange: (value: number) => void;
};

function SizeInput({ label, value, onChange }: SizeInputProps) {
	// The field keeps what is being typed (like "2.") until it is a whole valid size
	const [draft, setDraft] = useState<string | null>(null);

	function handleText(text: string) {
		const size = Number(text);
		const isValid =
			text.trim() !== "" &&
			Number.isFinite(size) &&
			size >= MIN_LABEL_CM &&
			size <= MAX_LABEL_CM;
		setDraft(isValid && size !== value ? null : text);
		if (isValid) onChange(size);
	}

	return (
		<input
			type="number"
			inputMode="decimal"
			min={MIN_LABEL_CM}
			max={MAX_LABEL_CM}
			step={0.1}
			aria-label={label}
			className="outline-none w-14"
			value={draft ?? String(value)}
			onChange={(e) => handleText(e.target.value)}
			onBlur={() => setDraft(null)}
		/>
	);
}

type PlaceTreeItemProps = {
	node: StoragePlaceNode;
	depth: number;
	selected: Record<string, boolean>;
	expandedFolders: Record<string, boolean>;
	forceExpanded: boolean;
	onTogglePlace: (key: string) => void;
	onToggleFolder: (key: string) => void;
};

function PlaceTreeItem({
	node,
	depth,
	selected,
	expandedFolders,
	forceExpanded,
	onTogglePlace,
	onToggleFolder,
}: PlaceTreeItemProps) {
	const { place } = node;
	const key = storagePlaceKey(place);

	const children = node.children.map((child) => (
		<PlaceTreeItem
			key={storagePlaceKey(child.place)}
			node={child}
			depth={depth + 1}
			selected={selected}
			expandedFolders={expandedFolders}
			forceExpanded={forceExpanded}
			onTogglePlace={onTogglePlace}
			onToggleFolder={onToggleFolder}
		/>
	));

	if (!place.isFolder) {
		return (
			<div>
				<label
					className="flex items-center gap-2 border-b py-2 pr-2 cursor-pointer hover:bg-slate-50"
					style={{ paddingLeft: depth * 16 + 28 }}
				>
					<input
						type="checkbox"
						checked={!!selected[key]}
						onChange={() => onTogglePlace(key)}
					/>
					<span>{place.name}</span>
				</label>
				{children}
			</div>
		);
	}

	const expanded = forceExpanded || !!expandedFolders[key];

	return (
		<div>
			<div
				className="flex items-center gap-1 border-b py-1 pr-2"
				style={{ paddingLeft: depth * 16 }}
			>
				<button
					className="p-1 rounded hover:bg-slate-100"
					onClick={() => onToggleFolder(key)}
					aria-label={expanded ? "Згорнути" : "Розгорнути"}
				>
					{expanded ? (
						<ChevronDown className="size-4" />
					) : (
						<ChevronRight className="size-4" />
					)}
				</button>
				<Folder className="size-4 text-gray-600" />
				<span className="font-medium">{place.name}</span>
			</div>
			{expanded ? children : null}
		</div>
	);
}

const CM_TO_PX = 96 / 2.54;
// The same width as the border-2 class of the label
const LABEL_BORDER_CM = 2 / CM_TO_PX;
const LABEL_PADDING_CM = 0.09;
const LABEL_GAP_CM = 0.1;
const MIN_FONT_CM = 0.15;

// Largest font size in cm at which the name fits into the given number of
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

type StoragePlaceLabelProps = {
	place: StoragePlace;
	codeType: LabelCodeType;
	// Size of the printed label
	widthCm: number;
	heightCm: number;
};

function StoragePlaceLabel({
	place,
	codeType,
	widthCm,
	heightCm,
}: StoragePlaceLabelProps) {
	const code = `0_${place.id}`;
	const innerWidth = widthCm - 2 * (LABEL_PADDING_CM + LABEL_BORDER_CM);
	const innerHeight = heightCm - 2 * (LABEL_PADDING_CM + LABEL_BORDER_CM);
	// cm units keep the printed label at the requested size
	const boxStyle = {
		width: `${widthCm}cm`,
		height: `${heightCm}cm`,
		padding: `${LABEL_PADDING_CM}cm`,
		paddingBottom: `${LABEL_PADDING_CM * 1.9}cm`,
		gap: `${LABEL_GAP_CM}cm`,
	};
	const nameClassName =
		"flex min-w-0 items-center justify-center overflow-hidden text-center font-bold leading-tight break-all";

	const skipNameParts = useStoragePlaceLabelsStore(
		(state) => state.skipNameParts,
	);

	const text = place.name.replace(skipNameParts, "");

	if (codeType === "qr") {
		// The code is square and as tall as the label, unless the label is too narrow for a name next to it
		const side = Math.min(innerHeight, innerWidth / 2);
		// The name may use two lines next to the code
		const fontSize = fontSizeFor(
			text,
			innerWidth - side - LABEL_GAP_CM,
			2,
			innerHeight * 0.42,
		);
		return (
			<div
				className="flex border-2 border-black break-inside-avoid"
				style={boxStyle}
			>
				<div
					className="flex shrink-0 self-center"
					style={{ width: `${side}cm`, height: `${side}cm` }}
				>
					<QRCode value={code} size={Math.round(side * CM_TO_PX)} />
				</div>
				<div className={nameClassName} style={{ fontSize: `${fontSize}cm` }}>
					{text}
				</div>
			</div>
		);
	}

	// A linear barcode needs the whole width of the label to stay scannable,
	// so the name goes below it
	const codeHeight = innerHeight * 0.52;
	return (
		<div
			className="flex flex-col border-2 border-black break-inside-avoid"
			style={boxStyle}
		>
			<div className="flex shrink-0" style={{ height: `${codeHeight}cm` }}>
				<Code128Barcode
					value={code}
					width={innerWidth * CM_TO_PX}
					height={codeHeight * CM_TO_PX}
				/>
			</div>
			<div
				className={`${nameClassName} flex-1 leading-none`}
				style={{
					fontSize: `${fontSizeFor(text, innerWidth, 1, innerHeight * 0.46)}cm`,
				}}
			>
				{text}
			</div>
		</div>
	);
}
