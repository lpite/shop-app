import { StoragePlace } from "../api/storage-place";

export type StoragePlaceNode = {
	place: StoragePlace;
	children: StoragePlaceNode[];
};

const EMPTY_REF = "00000000-0000-0000-0000-000000000000";

// 1C gives refs as GUIDs. Compare them without dashes and case so that any
// notation of the same ref matches. A missing or zero ref means "none".
function normalizeRef(ref: string | null | undefined) {
	const value = (ref ?? "").trim().toLowerCase().replace(/-/g, "");
	return !value || value === EMPTY_REF.replace(/-/g, "") ? null : value;
}

// The ref tells places apart. The name (the 1C code) is only a fallback for
// places that come without a ref.
export function storagePlaceKey(place: StoragePlace) {
	return normalizeRef(place.ref) ?? place.name;
}

// Folders go first, like in the 1C tree, and numbered names are sorted as numbers (2 before 10)
const byFolderThenName = (a: StoragePlaceNode, b: StoragePlaceNode) =>
	Number(b.place.isFolder) - Number(a.place.isFolder) ||
	a.place.name.localeCompare(b.place.name, undefined, { numeric: true });

// Builds the tree from parentRef. Numbers (id) are not used for this, because
// folders usually have no number and would all merge into one.
export function buildStoragePlaceTree(
	places: StoragePlace[],
): StoragePlaceNode[] {
	const nodes = new Map<string, StoragePlaceNode>();
	for (const place of places) {
		const key = storagePlaceKey(place);
		if (!nodes.has(key)) nodes.set(key, { place, children: [] });
	}

	const roots: StoragePlaceNode[] = [];
	for (const node of nodes.values()) {
		const parentRef = normalizeRef(node.place.parentRef);
		const parent = parentRef ? nodes.get(parentRef) : undefined;
		if (parent && parent !== node) {
			parent.children.push(node);
		} else {
			roots.push(node);
		}
	}

	return sortNodes(roots.flatMap(keepLive));
}

// A place marked for deletion leaves the tree, but its children stay under the closest live ancestor
function keepLive(node: StoragePlaceNode): StoragePlaceNode[] {
	const children = node.children.flatMap(keepLive);
	if (node.place.deletionMark) return children;
	return [{ ...node, children }];
}

function sortNodes(nodes: StoragePlaceNode[]): StoragePlaceNode[] {
	nodes.sort(byFolderThenName);
	for (const node of nodes) sortNodes(node.children);
	return nodes;
}

export function filterStoragePlaceTree(
	nodes: StoragePlaceNode[],
	query: string,
): StoragePlaceNode[] {
	const q = query.trim().toLowerCase();
	if (!q) return nodes;

	const result: StoragePlaceNode[] = [];
	for (const node of nodes) {
		if (node.place.name.toLowerCase().includes(q)) {
			result.push(node);
			continue;
		}
		const children = filterStoragePlaceTree(node.children, q);
		if (children.length) result.push({ ...node, children });
	}
	return result;
}

// All places that can get a label, in tree order
export function collectStoragePlaces(
	nodes: StoragePlaceNode[],
): StoragePlace[] {
	const result: StoragePlace[] = [];
	for (const node of nodes) {
		if (!node.place.isFolder) result.push(node.place);
		result.push(...collectStoragePlaces(node.children));
	}
	return result;
}
