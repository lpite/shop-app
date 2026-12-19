class BarcodeState {
	private openHandler: ((barcode: string) => void) | null = null;
	private closeHandler: (() => void) | null = null;

	register(open: (barcode: string) => void, close: () => void) {
		this.openHandler = open;
		this.closeHandler = close;
	}

	openPopup(barcode: string) {
		if (this.openHandler) {
			this.openHandler(barcode);
		} else {
			console.error("something wrong ");
		}
	}

	closePopup() {
		if (this.closeHandler) {
			this.closeHandler();
		} else {
			console.error("something wrong");
		}
	}
}

export const BarcodeDialog = new BarcodeState();
