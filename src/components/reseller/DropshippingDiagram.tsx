import {
  DROPSHIPPING_SQUARE_SRC,
  DROPSHIPPING_WIDE_SRC,
} from "./dropshippingImages";

/** Owner-supplied dropshipping diagrams — exact images, unmodified. */
export function DropshippingDiagramWide() {
  return (
    <img
      src={DROPSHIPPING_WIDE_SRC}
      alt="How Dropshipping Works — Customer, Dropshipper, Supplier"
      width={1000}
      height={500}
      loading="lazy"
      className="w-full rounded-2xl border border-border bg-white shadow-card"
    />
  );
}

export function DropshippingDiagramSquare() {
  return (
    <img
      src={DROPSHIPPING_SQUARE_SRC}
      alt="Dropshipping Model"
      width={1500}
      height={1500}
      loading="lazy"
      className="w-full rounded-2xl border border-border bg-white shadow-card"
    />
  );
}
