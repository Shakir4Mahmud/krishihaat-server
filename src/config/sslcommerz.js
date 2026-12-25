import { env } from "./env.js";
import { ApiError } from "../utils/ApiError.js";

const base = () =>
  env.ssl.isLive ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com";

export const isLivePayment = env.ssl.isLive;
export const hasLiveCredentials = Boolean(env.ssl.storeId && env.ssl.storePassword);

export function isSimulatedPayment() {
  return !hasLiveCredentials;
}

async function postForm(url, params) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new ApiError(502, `Payment gateway responded with ${response.status}`);
  }
  return response.json();
}

export async function initPayment(order) {
  // Without sandbox credentials the app still demonstrates the full flow via
  // a local simulated checkout page. No real money is ever involved.
  if (isSimulatedPayment()) {
    return {
      simulated: true,
      GatewayPageURL: `${env.clientUrl}/payment/mock?tran_id=${encodeURIComponent(order.tranId)}`,
      status: "SUCCESS",
    };
  }

  const params = {
    store_id: env.ssl.storeId,
    store_passwd: env.ssl.storePassword,
    total_amount: Number(order.totalAmount).toFixed(2),
    currency: "BDT",
    tran_id: order.tranId,
    success_url: env.ssl.successUrl,
    fail_url: env.ssl.failUrl,
    cancel_url: env.ssl.cancelUrl,
    ipn_url: env.ssl.ipnUrl,
    emi_option: 0,
    cus_name: order.buyerName,
    cus_email: order.buyerEmail,
    cus_add1: order.deliveryAddress,
    cus_city: order.deliveryDistrict,
    cus_state: order.deliveryDistrict,
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    cus_phone: order.buyerPhone,
    shipping_method: "NO",
    product_name: order.batchTitle,
    product_category: order.cropName || "Agriculture",
    product_profile: "general",
  };

  let data;
  try {
    data = await postForm(`${base()}/gwprocess/v4/api.php`, params);
  } catch (error) {
    console.error("[sslcommerz] could not start payment:", error.message);
    throw new ApiError(502, "Payment gateway is not reachable. Please try again.");
  }

  if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
    throw new ApiError(502, data.failedreason || "Could not start SSLCommerz checkout");
  }
  return { ...data, simulated: false };
}

export async function validatePayment({ valId, tranId, amount }) {
  if (isSimulatedPayment()) {
    return { status: "VALID", tran_id: tranId, amount: String(amount), val_id: valId || "SIMULATED" };
  }
  if (!valId) return { status: "FAILED" };

  const query = new URLSearchParams({
    val_id: valId,
    store_id: env.ssl.storeId,
    store_passwd: env.ssl.storePassword,
    format: "json",
  });
  const url = `${base()}/validator/api/validationserverAPI.php?${query}`;

  // try 3 times, because the sandbox is sometimes slow
  let data = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      data = await response.json();
      break;
    } catch (error) {
      console.error(`[sslcommerz] validation attempt ${attempt} failed:`, error.message);
    }
  }

  if (!data) return { status: "UNKNOWN" };

  // VALIDATED means this payment was already checked once. It is still paid.
  if (data.status !== "VALID" && data.status !== "VALIDATED") return { status: "FAILED" };

  const gatewayAmount = Number(data.amount);
  const expectedAmount = Number(amount);
  const matches =
    data.tran_id === tranId &&
    Number.isFinite(gatewayAmount) &&
    Math.abs(gatewayAmount - expectedAmount) < 0.01;

  return matches ? data : { status: "FAILED", reason: "amount or transaction mismatch" };
}