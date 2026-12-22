import { fetcher } from "../utils/fetcher";

export type StoragePlace = {
	id: number;
	name: string;
	isFolder: boolean;
	deletionMark: boolean;
	parentId: number | null;
	ref: string;
	parentRef: string | null;
};

function getList() {
	return fetcher<StoragePlace[]>({
		url: "/shop/hs/api/storage-places",
		method: "GET",
	});
}

export const StoragePlace = { getList };
