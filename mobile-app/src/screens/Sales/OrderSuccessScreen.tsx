import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '../../store';
import { clearCart } from '../../store/slices/cartSlice';
import axios from 'axios';
import { getApiBaseUrl } from '../../services/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
// @ts-ignore - @expo/vector-icons is available via expo dependency
import { MaterialIcons as Icon } from '@expo/vector-icons';

const OrderSuccessScreen = () => {
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const { user, token } = useSelector((state: RootState) => state.auth);
  const { items: cartItems } = useSelector((state: RootState) => state.cart);

  const [time, setTime] = useState(3);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasSavedPayment, setHasSavedPayment] = useState(false);
  const [receipt, setReceipt] = useState<{
    receiptNumber?: string;
    hdfcOrderId?: string;
    orderReferenceNo?: string;
    amount?: number;
    orderId?: string;
    message?: string;
  } | null>(null);
  const intervalId = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    loadSessionId();
    loadReceipt();
  }, []);

  const loadSessionId = async () => {
    try {
      const storedSessionId = await AsyncStorage.getItem('sessionId');
      setSessionId(storedSessionId);
    } catch (error) {
      console.error('Error loading session ID:', error);
    }
  };

  const loadReceipt = async () => {
    try {
      const raw = await AsyncStorage.getItem('paymentReceipt');
      if (raw) setReceipt(JSON.parse(raw));
    } catch (error) {
      console.error('Error loading payment receipt:', error);
    }
  };

  useEffect(() => {
    const processOrder = async () => {
      const skipOrderId = (await AsyncStorage.getItem('skipOrderId'))?.trim();
      if ((skipOrderId || sessionId) && !hasSavedPayment) {
        if (sessionId && !skipOrderId && cartItems.length > 0) {
          savePayment();
          return;
        }
        dispatch(clearCart());
        await AsyncStorage.removeItem('cart');
        await AsyncStorage.removeItem('shippingInfo');
        await AsyncStorage.removeItem('orderReferenceNo');
        await AsyncStorage.removeItem('skipOrderId');
        await AsyncStorage.removeItem('sessionId');
        await AsyncStorage.removeItem('paymentMethod');
        await AsyncStorage.removeItem('hdfcOrderId');
        await AsyncStorage.removeItem('hdfcPaymentUrl');
        setHasSavedPayment(true);
        setLoading(false);
        return;
      }

      if (!hasSavedPayment) {
        dispatch(clearCart());
        await AsyncStorage.removeItem('cart');
        setHasSavedPayment(true);
        setLoading(false);
      }
    };
    processOrder();
  }, [sessionId, cartItems, hasSavedPayment]);

  const savePayment = async () => {
    try {
      setLoading(true);
      const payment = await axios.post(
        `${getApiBaseUrl()}/user/payment-success`,
        {
          sessionId: sessionId,
          orderItems: cartItems,
        },
        {
          headers: {
            Authorization: token,
          },
        }
      );

      if (payment.status === 200) {
        if (user?.isCommissionEnabled) {
          await afterPaymentSuccess(payment.data.order, cartItems);
        }
        dispatch(clearCart());
        await AsyncStorage.removeItem('cart');
        await AsyncStorage.removeItem('sessionId');
        setHasSavedPayment(true);
      }
    } catch (error: any) {
      console.error('Error saving payment:', error);
    } finally {
      setLoading(false);
    }
  };

  const commissionCalculation = (cartItems: any[], amount: number) => {
    const totalCommission = cartItems.reduce((sum, item) => {
      const companyId = item?.pricingCompanyId || null;
      const ranges = (item?.priceRange || []).filter((range: any) => {
        if (!companyId || companyId === 'default') {
          return !range.companyId || range.companyId === 'default' || range.isDefault;
        }
        return String(range.companyId) === String(companyId);
      });
      const quantity = item.quantity || 0;
      const matched =
        ranges.find(
          (range: any) =>
            quantity >= parseFloat(range.from) && quantity <= parseFloat(range.to)
        ) ||
        item.priceRange?.find(
          (range: any) =>
            quantity >= parseFloat(range.from) && quantity <= parseFloat(range.to)
        );
      const commissionPercent = matched ? parseFloat(matched.commission) || 0 : 0;
      const commissionAmount = (amount * commissionPercent) / 100;
      return sum + commissionAmount;
    }, 0);
    return Number(totalCommission);
  };

  const afterPaymentSuccess = async (data: any, cartItems: any[]) => {
    try {
      setLoading(true);
      const apiParams = {
        userId: user?.parentId || user?._id,
        orderId: data?._id,
        commissionAmount: commissionCalculation(cartItems, data?.amount),
        percentageRate: data?.percentageRate,
        commissionFrom: 'Sales',
      };
      const payment = await axios.post(
        `${getApiBaseUrl()}/commissions`,
        apiParams,
        {
          headers: {
            Authorization: token,
          },
        }
      );

      if (payment.status === 201) {
        dispatch(clearCart());
        setHasSavedPayment(true);
      }
    } catch (error: any) {
      console.error('Error processing commission:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    intervalId.current = setInterval(() => {
      if (!loading) {
        setTime((prev) => {
          const temp = prev - 1;
          if (temp === 0) {
            if (intervalId.current) {
              clearInterval(intervalId.current);
            }
            navigation.navigate('Orders' as never);
          }
          return temp;
        });
      }
    }, 1000);

    return () => {
      if (intervalId.current) {
        clearInterval(intervalId.current);
      }
    };
  }, [loading, navigation]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Processing your order...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.iconContainer}>
          <Icon name="check-circle" size={64} color="#22ba20" />
        </View>
        <Text style={styles.title}>Transaction Successful</Text>
        <Text style={styles.successMessage}>
          {receipt?.message || 'Payment successful'}
        </Text>
        <View style={styles.receiptBox}>
          <View style={styles.receiptRow}>
            <Text style={styles.receiptLabel}>Order number</Text>
            <Text style={styles.receiptValue}>
              {receipt?.orderReferenceNo || receipt?.hdfcOrderId || receipt?.orderId || '—'}
            </Text>
          </View>
          {!!receipt?.hdfcOrderId && (
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Payment order ID</Text>
              <Text style={styles.receiptValue}>{receipt.hdfcOrderId}</Text>
            </View>
          )}
          <View style={styles.receiptRow}>
            <Text style={styles.receiptLabel}>Amount</Text>
            <Text style={styles.receiptValue}>
              ₹{Number(receipt?.amount || 0).toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </Text>
          </View>
          {!!receipt?.receiptNumber && (
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Receipt</Text>
              <Text style={styles.receiptValue}>{receipt.receiptNumber}</Text>
            </View>
          )}
        </View>
        <Text style={styles.subtitle}>
          Redirecting to orders in {time} sec
        </Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => navigation.navigate('Orders' as never)}
        >
          <Text style={styles.buttonText}>Go to Orders</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  content: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    width: '100%',
    maxWidth: 400,
  },
  iconContainer: {
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    textAlign: 'center',
  },
  successMessage: {
    fontSize: 16,
    color: '#15803d',
    fontWeight: '600',
    marginBottom: 16,
    textAlign: 'center',
  },
  receiptBox: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 8,
  },
  receiptLabel: {
    fontSize: 13,
    color: '#64748b',
  },
  receiptValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
    flexShrink: 1,
    textAlign: 'right',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 32,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
});

export default OrderSuccessScreen;
