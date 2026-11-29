package com.jarvis.retroarcade;

import android.app.Activity;
import androidx.annotation.NonNull;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClient.ProductType;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "JarvisBilling")
public class JarvisBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private BillingClient billingClient;
    private PluginCall pendingPurchase;

    private static final String MONTHLY = "jarvis_premium_monthly";
    private static final String YEARLY = "jarvis_premium_yearly";
    private static final String LIFETIME = "jarvis_premium_lifetime";
    private static final String CLOUD = "jarvis_cloud_monthly"; // abonnement Kartouch Cloud (jeu en streaming)

    @Override
    public void load() {
        billingClient = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
        connect();
    }

    private void connect() { connect(null, null); }

    // Lance la connexion et exécute onReady une fois Google Play Billing prêt
    // (la connexion est asynchrone : isReady() est faux juste après startConnection).
    private void connect(Runnable onReady, java.util.function.Consumer<String> onError) {
        if (billingClient.isReady()) { if (onReady != null) onReady.run(); return; }
        billingClient.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(@NonNull BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) { if (onReady != null) onReady.run(); }
                else if (onError != null) onError.accept("Google Play Billing indisponible : " + result.getDebugMessage());
            }
            @Override public void onBillingServiceDisconnected() {}
        });
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        connect();
        JSObject ret = new JSObject();
        ret.put("available", billingClient != null && billingClient.isReady());
        call.resolve(ret);
    }

    @PluginMethod
    public void purchase(PluginCall call) {
        String productId = call.getString("productId", "");
        if (!isKnownProduct(productId)) {
            call.reject("Unknown Kartouch product: " + productId);
            return;
        }
        if (pendingPurchase != null) {
            call.reject("Un achat est déjà en cours");
            return;
        }
        pendingPurchase = call;
        connect(() -> launchPurchase(productId), this::rejectPending);
    }

    private void launchPurchase(String productId) {
        String type = productId.equals(LIFETIME) ? ProductType.INAPP : ProductType.SUBS;
        List<QueryProductDetailsParams.Product> products = new ArrayList<>();
        products.add(QueryProductDetailsParams.Product.newBuilder()
                .setProductId(productId)
                .setProductType(type)
                .build());

        billingClient.queryProductDetailsAsync(
                QueryProductDetailsParams.newBuilder().setProductList(products).build(),
                (result, queryResult) -> {
                    // Billing Library 8+ : le résultat est un QueryProductDetailsResult, plus une List.
                    List<ProductDetails> details = queryResult == null ? null : queryResult.getProductDetailsList();
                    if (result.getResponseCode() != BillingClient.BillingResponseCode.OK || details == null || details.isEmpty()) {
                        rejectPending("Product unavailable: " + result.getDebugMessage());
                        return;
                    }
                    ProductDetails pd = details.get(0);
                    BillingFlowParams.ProductDetailsParams.Builder p = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(pd);
                    if (ProductType.SUBS.equals(type)) {
                        List<ProductDetails.SubscriptionOfferDetails> offers = pd.getSubscriptionOfferDetails();
                        if (offers == null || offers.isEmpty()) { rejectPending("No subscription offer available"); return; }
                        p.setOfferToken(offers.get(0).getOfferToken());
                    }
                    Activity activity = getActivity();
                    if (activity == null) { rejectPending("No Android activity"); return; }
                    List<BillingFlowParams.ProductDetailsParams> flowProducts = new ArrayList<>();
                    flowProducts.add(p.build());
                    BillingFlowParams flow = BillingFlowParams.newBuilder()
                            .setProductDetailsParamsList(flowProducts)
                            .build();
                    billingClient.launchBillingFlow(activity, flow);
                });
    }

    @PluginMethod
    public void restore(PluginCall call) {
        connect(() -> queryOwned(call, ProductType.SUBS, new JSArray()), call::reject);
    }

    // Rassemble TOUS les achats actifs (abonnements puis achats uniques) : Premium et Cloud peuvent coexister.
    // Le premier achat est aussi renvoyé à plat, pour les anciennes versions de l'interface.
    private void queryOwned(PluginCall call, String type, JSArray found) {
        billingClient.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(type).build(),
                (result, purchases) -> {
                    if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        call.reject(result.getDebugMessage());
                        return;
                    }
                    for (Purchase purchase : purchases) {
                        if (purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                        acknowledgeIfNeeded(purchase);
                        found.put(describe(purchase));
                    }
                    if (ProductType.SUBS.equals(type)) { queryOwned(call, ProductType.INAPP, found); return; }
                    JSObject ret = new JSObject().put("active", found.length() > 0).put("purchases", found);
                    if (found.length() > 0) {
                        try {
                            org.json.JSONObject first = found.getJSONObject(0);
                            java.util.Iterator<String> k = first.keys();
                            while (k.hasNext()) { String key = k.next(); ret.put(key, first.get(key)); }
                        } catch (org.json.JSONException ignored) { }
                    }
                    call.resolve(ret);
                });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult result, List<Purchase> purchases) {
        if (result.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null && !purchases.isEmpty()) {
            for (Purchase purchase : purchases) {
                String productId = purchase.getProducts().isEmpty() ? "unknown" : purchase.getProducts().get(0);
                if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    acknowledgeIfNeeded(purchase);
                    if (pendingPurchase != null) { resolveActive(pendingPurchase, purchase); pendingPurchase = null; }
                    return;
                }
                if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    // Paiement différé (espèces, virement…) : ne pas débloquer, ne pas rejeter.
                    // Google renverra onPurchasesUpdated quand il sera validé ; "restore" le récupère aussi.
                    if (pendingPurchase != null) {
                        pendingPurchase.resolve(new JSObject().put("active", false).put("pending", true).put("productId", productId));
                        pendingPurchase = null;
                    }
                    return;
                }
            }
        }
        if (pendingPurchase != null) {
            String msg = result.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED
                    ? "Achat annulé" : "Achat impossible (code " + result.getResponseCode() + ") " + result.getDebugMessage();
            pendingPurchase.reject(msg);
            pendingPurchase = null;
        }
    }

    private void acknowledgeIfNeeded(Purchase purchase) {
        if (purchase.isAcknowledged()) return;
        billingClient.acknowledgePurchase(
                com.android.billingclient.api.AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.getPurchaseToken()).build(),
                result -> {}
        );
    }

    // Le jeton d'achat permet au serveur (backend/server.js) de vérifier l'achat auprès de Google.
    private void resolveActive(PluginCall call, Purchase purchase) {
        call.resolve(describe(purchase));
    }

    private JSObject describe(Purchase purchase) {
        String productId = purchase.getProducts().isEmpty() ? "unknown" : purchase.getProducts().get(0);
        return new JSObject()
                .put("active", true)
                .put("productId", productId)
                .put("purchaseToken", purchase.getPurchaseToken())
                .put("orderId", purchase.getOrderId())
                .put("packageName", getContext().getPackageName());
    }

    private void rejectPending(String message) {
        if (pendingPurchase != null) {
            pendingPurchase.reject(message);
            pendingPurchase = null;
        }
    }

    private boolean isKnownProduct(String id) {
        return MONTHLY.equals(id) || YEARLY.equals(id) || LIFETIME.equals(id) || CLOUD.equals(id);
    }
}
