import { CartProvider } from "@/modules/shop/components/cart";

/** El carrito (barra flotante + hoja) vive acá para no perderse al pasar del catálogo a un producto. */
export default function TiendaLayout({ children }: LayoutProps<"/tienda">) {
  return <CartProvider>{children}</CartProvider>;
}
