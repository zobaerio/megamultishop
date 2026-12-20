import { Link } from "react-router-dom";
import { Trash2, Minus, Plus, ShoppingCart } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { baseUnitPrice, tierForQty, unitPriceFor } from "@/lib/pricing";
import BackButton from "@/components/ui/BackButton";

export default function Cart() {
  const { items, removeFromCart, updateQuantity, subtotal, totalItems } = useCart();

  if (items.length === 0) {
    return (
      <div className="container py-16 text-center">
        <ShoppingCart className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
        <h1 className="text-2xl font-display font-bold mb-2">Your cart is empty</h1>
        <p className="text-muted-foreground mb-6">Add some products to get started!</p>
        <Link
          to="/products"
          className="inline-block px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity"
        >
          Start Shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="container py-6">
      <BackButton />
      <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground mb-6">
        Shopping Cart ({totalItems} items)
      </h1>

      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-3 gap-6">
        {/* Items */}
        <div className="md:col-span-2 space-y-3">
          {items.map(({ product, quantity, selectedSize, selectedImage }) => (
            <div key={`${product.id}-${selectedSize || ''}-${selectedImage || ''}`} className="bg-card rounded-lg border border-border p-4 flex gap-4">
              <Link to={`/product/${product.slug}`} className="w-20 h-20 bg-muted rounded flex-shrink-0 overflow-hidden flex items-center justify-center text-xs text-muted-foreground text-center p-1">
                {(selectedImage || (product.images && product.images.length > 0 && product.images[0])) ? (
                  <img src={selectedImage || product.images[0]} alt={product.name} loading="lazy" className="w-full h-full object-cover" />
                ) : (
                  <span>{product.name.split(' ').slice(0, 2).join(' ')}</span>
                )}
              </Link>

              <div className="flex-1 min-w-0">
                <Link to={`/product/${product.slug}`} className="font-medium text-sm text-foreground hover:text-primary line-clamp-1">
                  {product.name}
                </Link>
                {selectedSize && (
                  <span className="text-xs text-muted-foreground">Size: {selectedSize}</span>
                )}
                <div className="text-sm mt-1">
                  {(() => {
                    const unit = unitPriceFor(product, quantity);
                    const tier = tierForQty(product, quantity);
                    return (
                      <>
                        <span className="font-bold text-primary">৳{unit.toLocaleString("en-IN")}</span>
                        {unit < baseUnitPrice(product) && (
                          <span className="text-muted-foreground line-through text-xs ml-1">৳{baseUnitPrice(product).toLocaleString("en-IN")}</span>
                        )}
                        <span className="text-muted-foreground text-xs ml-1">
                          × {quantity} = ৳{(unit * quantity).toLocaleString("en-IN")}
                        </span>
                        {tier && (
                          <span className="ml-2 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
                            পাইকারি দাম ({tier.minQty}+)
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>
                <div className="flex items-center justify-between mt-2">
                  <div className="flex items-center border border-border rounded">
                    <button onClick={() => updateQuantity(product.id, quantity - 1, selectedSize, selectedImage)} className="p-1 hover:bg-muted">
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-sm">{quantity}</span>
                    <button onClick={() => updateQuantity(product.id, quantity + 1, selectedSize, selectedImage)} className="p-1 hover:bg-muted">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button onClick={() => removeFromCart(product.id, selectedSize, selectedImage)} className="text-destructive hover:opacity-80 p-1">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Summary */}
        <div className="bg-card rounded-lg border border-border p-5 h-fit sticky top-[98px]">
          <h2 className="font-display font-bold text-foreground mb-4">Order Summary</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-medium">৳{subtotal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Delivery</span>
              <span className="text-muted-foreground text-xs">Calculated at checkout</span>
            </div>
          </div>
          <div className="border-t border-border my-4" />
          <div className="flex justify-between font-bold text-lg mb-4">
            <span>Total</span>
            <span className="text-primary">৳{subtotal}</span>
          </div>
          <Link
            to="/checkout"
            className="block w-full text-center px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity"
          >
            Proceed to Checkout
          </Link>
        </div>
      </div>
    </div>
  );
}
