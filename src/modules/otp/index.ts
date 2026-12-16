/**
 * Módulo otp: el cliente se identifica con su celular y un código por SMS, sin cuenta.
 *
 * Servidor:  getCustomerSession() (dentro de <Suspense>), requireCustomer() en Server Actions.
 * Acciones:  requestOtp, verifyOtp, setCustomerName, signOutCustomer.
 * Cliente:   <PhoneVerification askName onVerified={(c) => …} /> desde "@/modules/otp/components/phone-verification".
 */
export { CustomerAuthError, getCustomerSession, requireCustomer, type CustomerSession } from "./session";
export { requestOtp, setCustomerName, signOutCustomer, verifyOtp } from "./actions";
