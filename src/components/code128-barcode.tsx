import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

// A Code128 barcode only scans reliably with a quiet zone of at least 10
// modules on each side
const QUIET_ZONE_MODULES = 10;

type Code128BarcodeProps = {
	value: string;
	// Size of the barcode in px
	width: number;
	height: number;
};

export function Code128Barcode({ value, width, height }: Code128BarcodeProps) {
	const ref = useRef<SVGSVGElement>(null);

	useEffect(() => {
		const svg = ref.current;
		if (!svg) return;

		// The first pass only measures how many modules the value needs. The
		// second one scales the bars and their quiet zones to the given width.
		JsBarcode(svg, value, {
			format: "CODE128",
			displayValue: false,
			width: 1,
			height,
			margin: 0,
		});
		const modules = Number(svg.getAttribute("viewBox")?.split(" ")[2]);
		if (!modules) return;

		const moduleWidth = width / (modules + 2 * QUIET_ZONE_MODULES);
		// The library rounds the width of the bars up to a whole pixel, so
		// round it down here to keep the barcode inside the label
		const barWidth = Math.floor(modules * moduleWidth);
		JsBarcode(svg, value, {
			format: "CODE128",
			displayValue: false,
			width: barWidth / modules,
			height,
			// The library treats a zero margin as "not set", so the quiet zone
			// goes into the left and right margins only
			margin: 0,
			marginLeft: QUIET_ZONE_MODULES * moduleWidth,
			marginRight: QUIET_ZONE_MODULES * moduleWidth,
		});
	}, [value, width, height]);

	return <svg ref={ref} />;
}
