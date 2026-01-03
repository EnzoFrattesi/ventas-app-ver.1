import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Print from "expo-print";
import { useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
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

import { COLORS, SPACING } from "../../constants/theme";
import { auth, db } from "../../services/firebase";
import { Product } from "../../types";

// Definimos el tipo para los items del carrito
interface CartItem extends Product {
  quantity: number;
}

export default function PointOfSale() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [cartVisible, setCartVisible] = useState(false);
  const [processing, setProcessing] = useState(false);

  // 1. CARGAR PRODUCTOS EN TIEMPO REAL
  useEffect(() => {
    const q = query(collection(db, "products"), orderBy("name", "asc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(
        (doc) => ({ id: doc.id, ...doc.data() } as Product)
      );
      setProducts(data);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // 2. LÓGICA DEL CARRITO
  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      Alert.alert("Sin Stock", "No quedan unidades de este producto.");
      return;
    }

    setCart((currentCart) => {
      const existing = currentCart.find((item) => item.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          Alert.alert(
            "Límite alcanzado",
            "No puedes vender más del stock disponible."
          );
          return currentCart;
        }
        return currentCart.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...currentCart, { ...product, quantity: 1 }];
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

  const cartTotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // 3. FINALIZAR VENTA (BATCH WRITE + PDF)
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

      // B. Crear registro de venta
      const saleRef = doc(collection(db, "sales"));
      batch.set(saleRef, {
        items: cart,
        total: cartTotal,
        date: serverTimestamp(),
        cashierId: auth.currentUser?.uid || "anon",
      });

      await batch.commit();

      // C. Generar Ticket
      await generateReceipt(cart, cartTotal, saleRef.id);

      setCart([]);
      setCartVisible(false);
      Alert.alert(
        "¡Venta Exitosa!",
        "Inventario actualizado y recibo generado."
      );
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Hubo un problema al procesar la venta.");
    } finally {
      setProcessing(false);
    }
  };

  // 4. GENERADOR DE PDF (TICKET)
  const generateReceipt = async (
    items: CartItem[],
    total: number,
    orderId: string
  ) => {
    const html = `
      <html>
        <body style="font-family: Helvetica; padding: 20px; text-align: center;">
          <h1>LICORERÍA APP</h1>
          <p>Orden #${orderId.slice(0, 6)}</p>
          <hr />
          <table style="width: 100%; text-align: left;">
            <tr><th>Prod</th><th>Cant</th><th>$$</th></tr>
            ${items
              .map(
                (item) => `
              <tr>
                <td>${item.name}</td>
                <td>x${item.quantity}</td>
                <td>$${(item.price * item.quantity).toFixed(2)}</td>
              </tr>
            `
              )
              .join("")}
          </table>
          <hr />
          <h2>TOTAL: $${total.toFixed(2)}</h2>
          <p>¡Gracias por su compra!</p>
        </body>
      </html>
    `;

    try {
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri);
    } catch (e) {
      console.log("Error printing", e);
    }
  };

  const handleLogout = () => {
    signOut(auth).then(() => router.replace("/"));
  };

  // RENDERIZADO ITEMS
  const renderProduct = ({ item }: { item: Product }) => (
    <TouchableOpacity
      style={[styles.productCard, item.stock === 0 && styles.disabledCard]}
      onPress={() => addToCart(item)}
      disabled={item.stock === 0}
    >
      <View style={styles.iconBox}>
        <MaterialCommunityIcons
          name="bottle-wine"
          size={32}
          color={item.stock > 0 ? COLORS.primary : "#555"}
        />
      </View>
      <Text style={styles.prodName} numberOfLines={2}>
        {item.name}
      </Text>
      <Text style={styles.prodPrice}>${item.price.toFixed(2)}</Text>
      <Text
        style={[styles.prodStock, item.stock < 5 && { color: COLORS.error }]}
      >
        {item.stock === 0 ? "AGOTADO" : `Stock: ${item.stock}`}
      </Text>
    </TouchableOpacity>
  );

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <View style={styles.container}>
      {/* --- HEADER ACTUALIZADO CON BOTÓN DE REPORTE --- */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>PUNTO DE VENTA</Text>
          <Text style={styles.subtitle}>Cajero Activo</Text>
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          {/* Botón para ir al Cierre de Caja */}
          <TouchableOpacity
            onPress={() => router.push("/(cashier)/closing" as any)}
            style={styles.iconBtn}
          >
            <MaterialCommunityIcons
              name="file-chart"
              size={22}
              color={COLORS.primary}
            />
          </TouchableOpacity>

          {/* Botón Salir */}
          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
            <MaterialCommunityIcons
              name="logout"
              size={22}
              color={COLORS.error}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Buscador */}
      <View style={styles.searchContainer}>
        <MaterialCommunityIcons
          name="magnify"
          size={24}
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

      {/* Lista de Productos */}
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
          contentContainerStyle={{ paddingBottom: 100 }}
          ListEmptyComponent={
            <Text style={{ color: "#fff", textAlign: "center" }}>
              No hay productos
            </Text>
          }
        />
      )}

      {/* Barra Inferior (Solo aparece si hay items en carrito) */}
      {cart.length > 0 && (
        <View style={styles.bottomBar}>
          <View>
            <Text style={styles.totalLabel}>{cartCount} Items</Text>
            <Text style={styles.totalAmount}>${cartTotal.toFixed(2)}</Text>
          </View>
          <TouchableOpacity
            style={styles.viewCartBtn}
            onPress={() => setCartVisible(true)}
          >
            <Text style={styles.viewCartText}>Ver Carrito</Text>
            <MaterialCommunityIcons name="chevron-up" size={24} color="#000" />
          </TouchableOpacity>
        </View>
      )}

      {/* MODAL CARRITO */}
      <Modal visible={cartVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Orden Actual</Text>
              <TouchableOpacity onPress={() => setCartVisible(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={24}
                  color={COLORS.textPrimary}
                />
              </TouchableOpacity>
            </View>

            <FlatList
              data={cart}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <View style={styles.cartItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cartItemName}>{item.name}</Text>
                    <Text style={styles.cartItemPrice}>
                      ${item.price} x {item.quantity}
                    </Text>
                  </View>
                  <View style={styles.qtyControls}>
                    <TouchableOpacity
                      onPress={() => updateQuantity(item.id, -1)}
                    >
                      <MaterialCommunityIcons
                        name="minus-circle-outline"
                        size={28}
                        color={COLORS.secondary}
                      />
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{item.quantity}</Text>
                    <TouchableOpacity
                      onPress={() => updateQuantity(item.id, 1)}
                    >
                      <MaterialCommunityIcons
                        name="plus-circle-outline"
                        size={28}
                        color={COLORS.primary}
                      />
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    onPress={() => removeFromCart(item.id)}
                    style={{ marginLeft: 10 }}
                  >
                    <MaterialCommunityIcons
                      name="delete"
                      size={24}
                      color={COLORS.error}
                    />
                  </TouchableOpacity>
                </View>
              )}
            />

            <View style={styles.checkoutSection}>
              <View style={styles.rowBetween}>
                <Text style={styles.totalText}>TOTAL A PAGAR:</Text>
                <Text style={styles.totalValue}>${cartTotal.toFixed(2)}</Text>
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
                      name="cash-register"
                      size={24}
                      color="#000"
                      style={{ marginRight: 10 }}
                    />
                    <Text style={styles.checkoutText}>COBRAR E IMPRIMIR</Text>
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
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.m,
  },

  // Header Actualizado
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: SPACING.m,
    marginBottom: SPACING.m,
  },
  title: { color: COLORS.primary, fontSize: 24, fontWeight: "bold" },
  subtitle: { color: COLORS.textSecondary, fontSize: 14 },

  // Estilos de botones del header
  iconBtn: {
    padding: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  logoutBtn: {
    padding: 10,
    backgroundColor: "rgba(255, 82, 82, 0.1)",
    borderRadius: 10,
    justifyContent: "center",
  },

  searchContainer: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.s,
    alignItems: "center",
    marginBottom: SPACING.m,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    marginLeft: SPACING.s,
    fontSize: 16,
  },

  productCard: {
    backgroundColor: COLORS.surface,
    width: "48%",
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.m,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#333",
  },
  disabledCard: { opacity: 0.5 },
  iconBox: { marginBottom: SPACING.s },
  prodName: {
    color: COLORS.textPrimary,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 4,
  },
  prodPrice: { color: COLORS.success, fontWeight: "bold", fontSize: 16 },
  prodStock: { color: COLORS.textSecondary, fontSize: 10, marginTop: 4 },

  bottomBar: {
    position: "absolute",
    bottom: 20,
    left: 20,
    right: 20,
    backgroundColor: "#333",
    borderRadius: 16,
    padding: SPACING.m,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.5,
  },
  totalLabel: { color: COLORS.textSecondary, fontSize: 12 },
  totalAmount: { color: COLORS.primary, fontSize: 20, fontWeight: "bold" },
  viewCartBtn: {
    backgroundColor: COLORS.primary,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  viewCartText: { color: "#000", fontWeight: "bold", marginRight: 5 },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.9)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: COLORS.background,
    height: "80%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: SPACING.l,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: SPACING.l,
  },
  modalTitle: { color: COLORS.textPrimary, fontSize: 22, fontWeight: "bold" },

  cartItem: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.l,
    borderBottomWidth: 1,
    borderBottomColor: "#333",
    paddingBottom: SPACING.s,
  },
  cartItemName: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "bold" },
  cartItemPrice: { color: COLORS.success },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 10 },
  qtyText: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "bold",
    width: 30,
    textAlign: "center",
  },

  checkoutSection: { marginTop: "auto", paddingTop: SPACING.m },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: SPACING.m,
  },
  totalText: { color: COLORS.textSecondary, fontSize: 18 },
  totalValue: { color: COLORS.primary, fontSize: 24, fontWeight: "bold" },
  checkoutBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    padding: SPACING.m,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  checkoutText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: 18,
    letterSpacing: 1,
  },
});
