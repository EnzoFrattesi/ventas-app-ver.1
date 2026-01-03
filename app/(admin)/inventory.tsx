import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc, // <--- Importamos updateDoc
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
import { db } from "../../services/firebase";
import { Product } from "../../types";

export default function InventoryScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Estado para saber si estamos editando (guarda el ID del producto)
  const [editingId, setEditingId] = useState<string | null>(null);

  // Estados del Formulario
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [category, setCategory] = useState("");

  // 1. LEER PRODUCTOS (READ)
  useEffect(() => {
    const q = query(collection(db, "products"), orderBy("name", "asc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const productsData: Product[] = snapshot.docs.map(
        (doc) =>
          ({
            id: doc.id,
            ...doc.data(),
          } as Product)
      );
      setProducts(productsData);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // 2. FUNCIÓN MAESTRA: CREAR O MODIFICAR
  const handleSaveProduct = async () => {
    if (!name || !price || !stock) {
      Alert.alert("Error", "Por favor completa todos los campos");
      return;
    }

    setIsSaving(true);
    try {
      const productData = {
        name,
        price: parseFloat(price),
        stock: parseInt(stock),
        category: category || "General",
        image: null,
      };

      if (editingId) {
        // --- MODO MODIFICAR ---
        const productRef = doc(db, "products", editingId);
        await updateDoc(productRef, productData);
        Alert.alert("Actualizado", "Producto modificado correctamente");
      } else {
        // --- MODO CREAR ---
        await addDoc(collection(db, "products"), productData);
        Alert.alert("Éxito", "Producto agregado correctamente");
      }

      closeModal();
    } catch (error) {
      Alert.alert("Error", "Ocurrió un problema al guardar");
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  // 3. PREPARAR FORMULARIO PARA EDITAR
  const handleEdit = (item: Product) => {
    setEditingId(item.id); // Marcamos que estamos editando este ID
    setName(item.name);
    setPrice(item.price.toString());
    setStock(item.stock.toString());
    setCategory(item.category);
    setModalVisible(true);
  };

  // 4. ELIMINAR (DELETE)
  const handleDelete = (id: string) => {
    Alert.alert("Confirmar", "¿Eliminar este producto?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => await deleteDoc(doc(db, "products", id)),
      },
    ]);
  };

  const closeModal = () => {
    setModalVisible(false);
    setEditingId(null); // Limpiamos el ID de edición
    setName("");
    setPrice("");
    setStock("");
    setCategory("");
  };

  const renderProduct = ({ item }: { item: Product }) => (
    <View style={styles.card}>
      <View style={styles.iconContainer}>
        <MaterialCommunityIcons
          name="bottle-wine"
          size={30}
          color={COLORS.primary}
        />
      </View>
      <View style={styles.infoContainer}>
        <Text style={styles.productName}>{item.name}</Text>
        <Text style={styles.productCategory}>{item.category}</Text>
        <View style={styles.detailsRow}>
          <Text style={styles.price}>${item.price.toFixed(2)}</Text>
          <Text style={[styles.stock, item.stock < 5 && styles.lowStock]}>
            Stock: {item.stock}
          </Text>
        </View>
      </View>

      {/* Botones de Acción */}
      <View style={styles.actions}>
        <TouchableOpacity
          onPress={() => handleEdit(item)}
          style={styles.actionBtn}
        >
          <MaterialCommunityIcons
            name="pencil"
            size={22}
            color={COLORS.primary}
          />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => handleDelete(item.id)}
          style={styles.actionBtn}
        >
          <MaterialCommunityIcons
            name="trash-can"
            size={22}
            color={COLORS.error}
          />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>INVENTARIO</Text>
        <Text style={styles.subtitle}>
          {products.length} Productos registrados
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color={COLORS.primary}
          style={{ marginTop: 50 }}
        />
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item.id}
          renderItem={renderProduct}
          contentContainerStyle={{ paddingBottom: 100 }}
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => setModalVisible(true)}
      >
        <MaterialCommunityIcons name="plus" size={30} color="#000" />
      </TouchableOpacity>

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {editingId ? "Editar Producto" : "Nuevo Producto"}
            </Text>

            <TextInput
              placeholder="Nombre"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.input}
              value={name}
              onChangeText={setName}
            />
            <View style={styles.row}>
              <TextInput
                placeholder="Precio"
                placeholderTextColor={COLORS.textSecondary}
                style={[styles.input, { flex: 1, marginRight: 10 }]}
                keyboardType="numeric"
                value={price}
                onChangeText={setPrice}
              />
              <TextInput
                placeholder="Stock"
                placeholderTextColor={COLORS.textSecondary}
                style={[styles.input, { flex: 1 }]}
                keyboardType="numeric"
                value={stock}
                onChangeText={setStock}
              />
            </View>
            <TextInput
              placeholder="Categoría"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.input}
              value={category}
              onChangeText={setCategory}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity onPress={closeModal} style={styles.cancelBtn}>
                <Text style={styles.btnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveProduct}
                style={styles.saveBtn}
              >
                <Text style={[styles.btnText, { color: "#000" }]}>
                  {isSaving
                    ? "Guardando..."
                    : editingId
                    ? "Actualizar"
                    : "Guardar"}
                </Text>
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
  header: { marginBottom: SPACING.l, marginTop: SPACING.m },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: COLORS.primary,
    letterSpacing: 1,
  },
  subtitle: { color: COLORS.textSecondary },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.m,
    flexDirection: "row",
    alignItems: "center",
    borderLeftWidth: 3,
    borderLeftColor: COLORS.secondary,
  },
  iconContainer: {
    width: 50,
    height: 50,
    backgroundColor: "#252525",
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
    marginRight: SPACING.m,
  },
  infoContainer: { flex: 1 },
  productName: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "bold" },
  productCategory: { color: COLORS.textSecondary, fontSize: 12 },
  detailsRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  price: { color: COLORS.success, fontWeight: "bold" },
  stock: { color: COLORS.textSecondary, fontSize: 12 },
  lowStock: { color: COLORS.error, fontWeight: "bold" },
  actions: { flexDirection: "row", gap: 5 },
  actionBtn: { padding: 8 },
  fab: {
    position: "absolute",
    bottom: 30,
    right: 30,
    backgroundColor: COLORS.primary,
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center",
    padding: SPACING.l,
  },
  modalContent: {
    backgroundColor: COLORS.surface,
    padding: SPACING.l,
    borderRadius: 16,
    borderColor: "#333",
    borderWidth: 1,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: SPACING.l,
    textAlign: "center",
  },
  input: {
    backgroundColor: "#121212",
    color: "#fff",
    borderWidth: 1,
    borderColor: "#333",
    borderRadius: 8,
    padding: 12,
    marginBottom: SPACING.m,
  },
  row: { flexDirection: "row" },
  modalButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: SPACING.m,
    gap: 10,
  },
  cancelBtn: { padding: 12 },
  saveBtn: { backgroundColor: COLORS.primary, padding: 12, borderRadius: 8 },
  btnText: { color: COLORS.textPrimary, fontWeight: "bold" },
});
