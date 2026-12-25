/**
 * Módulo otp: el cliente se identifica solo con su celular, sin cuenta, mail ni código.
 * La primera vez deja su nombre. Como no se verifica que el número sea suyo, con el celular solo se
 * reserva y se ven los sellos: mover o cancelar un turno pide el link privado (/turno/<token>).
 * La sesión dura 20 minutos y se borra al terminar la reserva o el pedido.
 *
 * Servidor:  getCustomerSession() (dentro de <Suspense>), requireCustomer() en Server Actions.
 * Acciones:  identifyCustomer, signOutCustomer.
 * Cliente:   <CustomerIdentify onDone={(c) => …} /> desde "@/modules/otp/components/customer-identify".
 */
export { CustomerAuthError, destroyCustomerSession, getCustomerSession, requireCustomer, type CustomerSession } from "./session";
export { identifyCustomer, signOutCustomer } from "./actions";
