import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { signOut } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { COLORS } from "../../constants/theme";
import { auth, db } from "../../services/firebase";
import { Product } from "../../types";
import { hp, normalize, wp } from "../../utils/responsive";

interface CartItem extends Product {
  quantity: number;
  discount: number; // Ahora representa el descuento TOTAL de la línea
}

export default function PointOfSale() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [cartVisible, setCartVisible] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"EFECTIVO" | "QR">(
    "EFECTIVO",
  );

  // 1. CARGAR PRODUCTOS
  useEffect(() => {
    const q = query(collection(db, "products"), orderBy("name", "asc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(
        (doc) => ({ id: doc.id, ...doc.data() }) as Product,
      );
      setProducts(data);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // 2. LÓGICA CARRITO
  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      Alert.alert("Sin Stock", "No quedan unidades.");
      return;
    }
    setCart((currentCart) => {
      const existing = currentCart.find((item) => item.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          Alert.alert("Límite", "No hay más stock disponible.");
          return currentCart;
        }
        return currentCart.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [...currentCart, { ...product, quantity: 1, discount: 0 }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((current) => current.filter((item) => item.id !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((current) => {
      return current.map((item) => {
        if (item.id === productId) {
          const newQty = item.quantity + delta;
          if (newQty > item.stock) return item;
          if (newQty < 1) return item;
          return { ...item, quantity: newQty };
        }
        return item;
      });
    });
  };

  const updateDiscount = (productId: string, delta: number) => {
    setCart((current) => {
      return current.map((item) => {
        if (item.id === productId) {
          const newDiscount = item.discount + delta;
          // Validación: Máximo 5 Bs de descuento TOTAL por fila
          if (newDiscount > 5) {
            Alert.alert(
              "Tope Máximo",
              "El descuento máximo es de 5 Bs por producto (grupo).",
            );
            return item;
          }
          if (newDiscount < 0) return item;
          return { ...item, discount: newDiscount };
        }
        return item;
      });
    });
  };

  // --- CÁLCULO CORREGIDO ---
  // Antes: (Precio - Descuento) * Cantidad
  // Ahora: (Precio * Cantidad) - Descuento
  const cartTotal = cart.reduce((sum, item) => {
    const lineSubtotal = item.price * item.quantity;
    const lineTotal = lineSubtotal - item.discount;
    return sum + lineTotal;
  }, 0);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // 3. FINALIZAR VENTA
  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setProcessing(true);

    try {
      const batch = writeBatch(db);

      // A. Restar stock
      cart.forEach((item) => {
        const productRef = doc(db, "products", item.id);
        batch.update(productRef, { stock: item.stock - item.quantity });
      });

      // B. Registrar venta
      const saleRef = doc(collection(db, "sales"));
      batch.set(saleRef, {
        items: cart,
        total: cartTotal,
        paymentMethod: paymentMethod,
        date: serverTimestamp(),
        cashierId: auth.currentUser?.uid || "anon",
        status: "completed",
      });

      await batch.commit();

      setCart([]);
      setCartVisible(false);
      setPaymentMethod("EFECTIVO");
      Alert.alert(
        "Venta Registrada",
        `Total cobrado: ${cartTotal.toFixed(2)} Bs`,
      );
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "No se pudo registrar la venta.");
    } finally {
      setProcessing(false);
    }
  };

  const handleLogout = () => {
    signOut(auth).then(() => router.replace("/"));
  };

  const renderProduct = ({ item }: { item: Product }) => (
    <TouchableOpacity
      style={[styles.productCard, item.stock === 0 && styles.disabledCard]}
      onPress={() => addToCart(item)}
      disabled={item.stock === 0}
    >
      <View style={styles.iconBox}>
        <MaterialCommunityIcons
          name="bottle-wine"
          size={normalize(30)}
          color={item.stock > 0 ? COLORS.primary : "#555"}
        />
      </View>
      <Text style={styles.prodName} numberOfLines={2}>
        {item.name}
      </Text>
      <Text style={styles.prodPrice}>{item.price.toFixed(2)} Bs</Text>
      <Text
        style={[styles.prodStock, item.stock < 5 && { color: COLORS.error }]}
      >
        {item.stock === 0 ? "AGOTADO" : `Stock: ${item.stock}`}
      </Text>
    </TouchableOpacity>
  );

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>PUNTO DE VENTA</Text>
          <Text style={styles.subtitle}>Cajero Activo</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <TouchableOpacity
            onPress={() => router.push("/(cashier)/closing" as any)}
            style={styles.iconBtn}
          >
            <MaterialCommunityIcons
              name="file-chart"
              size={normalize(20)}
              color={COLORS.primary}
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
            <MaterialCommunityIcons
              name="logout"
              size={normalize(20)}
              color={COLORS.error}
            />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchContainer}>
        <MaterialCommunityIcons
          name="magnify"
          size={normalize(22)}
          color={COLORS.textSecondary}
        />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar licor..."
          placeholderTextColor={COLORS.textSecondary}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {loading ? (
        <ActivityIndicator
          color={COLORS.primary}
          size="large"
          style={{ marginTop: 50 }}
        />
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.id}
          renderItem={renderProduct}
          numColumns={2}
          columnWrapperStyle={{ justifyContent: "space-between" }}
          contentContainerStyle={{ paddingBottom: hp(15) }}
          ListEmptyComponent={
            <Text style={{ color: "#fff", textAlign: "center" }}>
              No hay productos
            </Text>
          }
        />
      )}

      {cart.length > 0 && (
        <View style={styles.bottomBar}>
          <View>
            <Text style={styles.totalLabel}>{cartCount} Items</Text>
            <Text style={styles.totalAmount}>{cartTotal.toFixed(2)} Bs</Text>
          </View>
          <TouchableOpacity
            style={styles.viewCartBtn}
            onPress={() => setCartVisible(true)}
          >
            <Text style={styles.viewCartText}>Ver Orden</Text>
            <MaterialCommunityIcons
              name="chevron-up"
              size={normalize(22)}
              color="#000"
            />
          </TouchableOpacity>
        </View>
      )}

      <Modal visible={cartVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Orden Actual</Text>
              <TouchableOpacity onPress={() => setCartVisible(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={normalize(24)}
                  color={COLORS.textPrimary}
                />
              </TouchableOpacity>
            </View>

            <FlatList
              data={cart}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <View style={styles.cartItem}>
                  {/* Bloque Izquierdo: Info y Descuento */}
                  <View style={{ flex: 1.2 }}>
                    <Text style={styles.cartItemName}>{item.name}</Text>
                    <Text style={styles.cartItemPrice}>
                      Unitario: {item.price} Bs
                    </Text>

                    {/* CONTROL DE DESCUENTO */}
                    <View style={styles.discountRow}>
                      <Text style={styles.discountLabel}>
                        Desc. Línea (Max 5):{" "}
                      </Text>
                      <View style={styles.discountControls}>
                        <TouchableOpacity
                          onPress={() => updateDiscount(item.id, -1)}
                          style={styles.miniBtn}
                        >
                          <Text style={styles.miniBtnText}>-</Text>
                        </TouchableOpacity>
                        <Text style={styles.discountValue}>
                          {item.discount}
                        </Text>
                        <TouchableOpacity
                          onPress={() => updateDiscount(item.id, 1)}
                          style={styles.miniBtn}
                        >
                          <Text style={styles.miniBtnText}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>

                  {/* Bloque Derecho: Cantidad y Totales */}
                  <View style={{ flex: 1, alignItems: "flex-end" }}>
                    {/* Cantidad */}
                    <View style={styles.qtyControls}>
                      <TouchableOpacity
                        onPress={() => updateQuantity(item.id, -1)}
                      >
                        <MaterialCommunityIcons
                          name="minus-circle-outline"
                          size={normalize(24)}
                          color={COLORS.secondary}
                        />
                      </TouchableOpacity>
                      <Text style={styles.qtyText}>{item.quantity}</Text>
                      <TouchableOpacity
                        onPress={() => updateQuantity(item.id, 1)}
                      >
                        <MaterialCommunityIcons
                          name="plus-circle-outline"
                          size={normalize(24)}
                          color={COLORS.primary}
                        />
                      </TouchableOpacity>
                    </View>

                    {/* SUBTOTAL (Sin Descuento) */}
                    <Text style={styles.subtotalLabel}>
                      Sub: {(item.price * item.quantity).toFixed(0)} Bs
                    </Text>

                    {/* TOTAL (Con Descuento) */}
                    <Text style={styles.finalItemTotal}>
                      Total:{" "}
                      {(item.price * item.quantity - item.discount).toFixed(2)}{" "}
                      Bs
                    </Text>

                    <TouchableOpacity
                      onPress={() => removeFromCart(item.id)}
                      style={{ marginTop: 5 }}
                    >
                      <MaterialCommunityIcons
                        name="delete"
                        size={normalize(20)}
                        color={COLORS.error}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            />

            <View style={styles.checkoutSection}>
              <View style={styles.rowBetween}>
                <Text style={styles.totalText}>TOTAL A PAGAR:</Text>
                <Text style={styles.totalValue}>{cartTotal.toFixed(2)} Bs</Text>
              </View>

              <Text style={styles.paymentLabel}>Método de Pago:</Text>
              <View style={styles.paymentMethods}>
                <TouchableOpacity
                  style={[
                    styles.paymentBtn,
                    paymentMethod === "EFECTIVO" && styles.paymentBtnActive,
                  ]}
                  onPress={() => setPaymentMethod("EFECTIVO")}
                >
                  <MaterialCommunityIcons
                    name="cash"
                    size={normalize(22)}
                    color={paymentMethod === "EFECTIVO" ? "#000" : "#888"}
                  />
                  <Text
                    style={[
                      styles.paymentText,
                      paymentMethod === "EFECTIVO" && styles.paymentTextActive,
                    ]}
                  >
                    Efectivo
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.paymentBtn,
                    paymentMethod === "QR" && styles.paymentBtnActive,
                  ]}
                  onPress={() => setPaymentMethod("QR")}
                >
                  <MaterialCommunityIcons
                    name="qrcode-scan"
                    size={normalize(22)}
                    color={paymentMethod === "QR" ? "#000" : "#888"}
                  />
                  <Text
                    style={[
                      styles.paymentText,
                      paymentMethod === "QR" && styles.paymentTextActive,
                    ]}
                  >
                    QR
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.checkoutBtn}
                onPress={handleCheckout}
                disabled={processing}
              >
                {processing ? (
                  <ActivityIndicator color="#000" />
                ) : (
                  <>
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={normalize(22)}
                      color="#000"
                      style={{ marginRight: 10 }}
                    />
                    <Text style={styles.checkoutText}>CONFIRMAR VENTA</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: wp(4) },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: hp(2),
    marginBottom: hp(2),
  },
  title: { color: COLORS.primary, fontSize: normalize(24), fontWeight: "bold" },
  subtitle: { color: COLORS.textSecondary, fontSize: normalize(14) },
  iconBtn: {
    padding: wp(2.5),
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  logoutBtn: {
    padding: wp(2.5),
    backgroundColor: "rgba(255, 82, 82, 0.1)",
    borderRadius: 10,
    justifyContent: "center",
  },
  searchContainer: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: wp(3),
    alignItems: "center",
    marginBottom: hp(2),
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    marginLeft: wp(2),
    fontSize: normalize(16),
  },

  productCard: {
    backgroundColor: COLORS.surface,
    width: wp(44),
    borderRadius: 12,
    padding: wp(4),
    marginBottom: hp(2),
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#333",
  },
  disabledCard: { opacity: 0.5 },
  iconBox: { marginBottom: hp(1) },
  prodName: {
    color: COLORS.textPrimary,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 4,
    fontSize: normalize(13),
    height: normalize(36),
    textAlignVertical: "center",
  },
  prodPrice: {
    color: COLORS.success,
    fontWeight: "bold",
    fontSize: normalize(15),
  },
  prodStock: {
    color: COLORS.textSecondary,
    fontSize: normalize(10),
    marginTop: 4,
  },

  bottomBar: {
    position: "absolute",
    bottom: hp(3),
    left: wp(5),
    right: wp(5),
    backgroundColor: "#333",
    borderRadius: 16,
    padding: wp(4),
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.5,
  },
  totalLabel: { color: COLORS.textSecondary, fontSize: normalize(12) },
  totalAmount: {
    color: COLORS.primary,
    fontSize: normalize(20),
    fontWeight: "bold",
  },
  viewCartBtn: {
    backgroundColor: COLORS.primary,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: hp(1.5),
    paddingHorizontal: wp(5),
    borderRadius: 12,
  },
  viewCartText: {
    color: "#000",
    fontWeight: "bold",
    marginRight: 5,
    fontSize: normalize(14),
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.9)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: COLORS.background,
    height: hp(85),
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: wp(5),
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: hp(2),
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: normalize(20),
    fontWeight: "bold",
  },

  cartItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: hp(2),
    borderBottomWidth: 1,
    borderBottomColor: "#333",
    paddingBottom: hp(1),
  },
  cartItemName: {
    color: COLORS.textPrimary,
    fontSize: normalize(15),
    fontWeight: "bold",
  },
  cartItemPrice: { color: COLORS.textSecondary, fontSize: normalize(12) },

  discountRow: { flexDirection: "row", alignItems: "center", marginTop: 8 },
  discountLabel: { color: COLORS.accent, fontSize: normalize(11) },
  discountControls: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#333",
    borderRadius: 5,
  },
  miniBtn: { paddingHorizontal: 10, paddingVertical: 5 },
  miniBtnText: { color: "#fff", fontWeight: "bold" },
  discountValue: {
    color: COLORS.primary,
    fontWeight: "bold",
    marginHorizontal: 5,
    fontSize: normalize(14),
  },

  qtyControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 5,
    justifyContent: "flex-end",
  },
  qtyText: {
    color: COLORS.textPrimary,
    fontSize: normalize(16),
    fontWeight: "bold",
    width: 25,
    textAlign: "center",
  },

  subtotalLabel: {
    color: COLORS.textSecondary,
    fontSize: normalize(11),
    marginBottom: 2,
  },
  finalItemTotal: {
    color: COLORS.success,
    fontWeight: "bold",
    fontSize: normalize(15),
  },

  checkoutSection: {
    marginTop: "auto",
    paddingTop: hp(2),
    borderTopWidth: 1,
    borderTopColor: "#333",
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: hp(2),
  },
  totalText: { color: COLORS.textSecondary, fontSize: normalize(16) },
  totalValue: {
    color: COLORS.primary,
    fontSize: normalize(22),
    fontWeight: "bold",
  },

  paymentLabel: {
    color: COLORS.textSecondary,
    marginBottom: 10,
    fontSize: normalize(14),
  },
  paymentMethods: { flexDirection: "row", gap: 10, marginBottom: hp(3) },
  paymentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: hp(1.5),
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#444",
    backgroundColor: "#222",
  },
  paymentBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  paymentText: {
    color: "#888",
    marginLeft: 8,
    fontWeight: "600",
    fontSize: normalize(14),
  },
  paymentTextActive: { color: "#000" },

  checkoutBtn: {
    backgroundColor: COLORS.success,
    borderRadius: 16,
    padding: hp(2),
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  checkoutText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: normalize(16),
    letterSpacing: 1,
  },
});
