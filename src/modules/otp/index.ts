/**
 * Módulo otp: el cliente se identifica con su celular y un código que le llega por mail, sin cuenta.
 * La primera vez deja nombre, apellido y mail; después el código va siempre a ese mail.
 *
 * Servidor:  getCustomerSession() (dentro de <Suspense>), requireCustomer() en Server Actions.
 * Acciones:  requestOtp, verifyOtp, setCustomerName, signOutCustomer.
 * Cliente:   <PhoneVerification onVerified={(c) => …} /> desde "@/modules/otp/components/phone-verification".
 */
export { CustomerAuthError, getCustomerSession, requireCustomer, type CustomerSession } from "./session";
export { requestOtp, setCustomerName, signOutCustomer, verifyOtp } from "./actions";
