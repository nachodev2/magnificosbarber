import { relations } from "drizzle-orm";
import { appointments } from "./appointments";
import { adminUsers } from "./auth";
import { barbers, barberServices, schedules, scheduleExceptions, services } from "./catalog";
import { customers, customerSessions } from "./customers";
import { loyaltyEntries } from "./loyalty";
import { payments } from "./payments";
import { orderItems, orders, productCategories, productImages, products } from "./shop";

export const barbersRelations = relations(barbers, ({ one, many }) => ({
  adminUser: one(adminUsers, { fields: [barbers.adminUserId], references: [adminUsers.id] }),
  services: many(barberServices),
  schedules: many(schedules),
  exceptions: many(scheduleExceptions),
  appointments: many(appointments),
}));

export const servicesRelations = relations(services, ({ many }) => ({
  barbers: many(barberServices),
  appointments: many(appointments),
}));

export const barberServicesRelations = relations(barberServices, ({ one }) => ({
  barber: one(barbers, { fields: [barberServices.barberId], references: [barbers.id] }),
  service: one(services, { fields: [barberServices.serviceId], references: [services.id] }),
}));

export const schedulesRelations = relations(schedules, ({ one }) => ({
  barber: one(barbers, { fields: [schedules.barberId], references: [barbers.id] }),
}));

export const scheduleExceptionsRelations = relations(scheduleExceptions, ({ one }) => ({
  barber: one(barbers, { fields: [scheduleExceptions.barberId], references: [barbers.id] }),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  appointments: many(appointments),
  loyaltyEntries: many(loyaltyEntries),
  orders: many(orders),
  sessions: many(customerSessions),
}));

export const customerSessionsRelations = relations(customerSessions, ({ one }) => ({
  customer: one(customers, { fields: [customerSessions.customerId], references: [customers.id] }),
}));

export const appointmentsRelations = relations(appointments, ({ one, many }) => ({
  customer: one(customers, { fields: [appointments.customerId], references: [customers.id] }),
  barber: one(barbers, { fields: [appointments.barberId], references: [barbers.id] }),
  service: one(services, { fields: [appointments.serviceId], references: [services.id] }),
  payments: many(payments),
  loyaltyEntries: many(loyaltyEntries),
}));

export const loyaltyEntriesRelations = relations(loyaltyEntries, ({ one }) => ({
  customer: one(customers, { fields: [loyaltyEntries.customerId], references: [customers.id] }),
  appointment: one(appointments, {
    fields: [loyaltyEntries.appointmentId],
    references: [appointments.id],
  }),
  author: one(adminUsers, { fields: [loyaltyEntries.authorId], references: [adminUsers.id] }),
}));

export const productCategoriesRelations = relations(productCategories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(productCategories, {
    fields: [products.categoryId],
    references: [productCategories.id],
  }),
  images: many(productImages),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, { fields: [orders.customerId], references: [customers.id] }),
  items: many(orderItems),
  payments: many(payments),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  appointment: one(appointments, {
    fields: [payments.appointmentId],
    references: [appointments.id],
  }),
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
}));
