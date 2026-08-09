import { createContext, useContext, useRef, useState, useCallback } from 'react';
import { Animated, Text, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/use-color-scheme';

type ToastType = 'success' | 'info' | 'error';

interface ToastMessage {
  message: string;
  type: ToastType;
  duration: number;
}

interface ToastContextValue {
  show: (message: string, options?: { type?: ToastType; duration?: number }) => void;
}

const ToastContext = createContext<ToastContextValue>({ show: () => {} });

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const show = useCallback((message: string, options?: { type?: ToastType; duration?: number }) => {
    const type = options?.type ?? 'success';
    const duration = options?.duration ?? 2000;

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    setToast({ message, type, duration });

    Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();

    timeoutRef.current = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(() => {
        setToast(null);
        timeoutRef.current = null;
      });
    }, duration);
  }, [opacity]);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {toast && (
        <ToastSurface
          message={toast.message}
          type={toast.type}
          opacity={opacity}
          isDark={isDark}
        />
      )}
    </ToastContext.Provider>
  );
}

const ICON_MAP: Record<ToastType, { name: keyof typeof Ionicons.glyphMap; color: string; colorDark: string }> = {
  success: { name: 'checkmark-circle', color: '#6A9E2E', colorDark: '#BAF082' },
  info: { name: 'information-circle', color: '#5B8DEF', colorDark: '#93C5FD' },
  error: { name: 'close-circle', color: '#E53E3E', colorDark: '#FC8181' },
};

function ToastSurface({
  message,
  type,
  opacity,
  isDark,
}: {
  message: string;
  type: ToastType;
  opacity: Animated.Value;
  isDark: boolean;
}) {
  const insets = useSafeAreaInsets();
  const icon = ICON_MAP[type];

  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: insets.top + 12,
        left: 24,
        right: 24,
        opacity,
        zIndex: 9999,
        elevation: 9999,
        pointerEvents: 'none',
      }}
    >
      <Pressable
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderRadius: 16,
          backgroundColor: isDark ? '#1A1A14' : '#FFFFFF',
          borderWidth: 1,
          borderColor: isDark ? '#2A2A22' : '#E8E6D8',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.12,
          shadowRadius: 12,
          elevation: 8,
        }}
      >
        <Ionicons name={icon.name} size={20} color={isDark ? icon.colorDark : icon.color} />
        <Text
          style={{
            flex: 1,
            fontSize: 14,
            fontFamily: 'Cabin',
            fontWeight: '600',
            color: isDark ? '#F6F4E9' : '#171409',
          }}
        >
          {message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
