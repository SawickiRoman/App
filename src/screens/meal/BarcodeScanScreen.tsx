import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
  type BarcodeType,
} from 'expo-camera';
import { PrimaryButton } from '../../components/PrimaryButton';
import { AppConfirmDialog } from '../../components/AppConfirmDialog';
import { Screen } from '../../components/Screen';
import { useTranslation } from '../../i18n';
import type { AddMealStackParamList } from '../../navigation/AddMealStack';
import { getByBarcode, type OpenFoodFactsFood } from '../../services/openFoodFacts';
import { useTheme } from '../../theme';
import { radius, spacing } from '../../theme/tokens';

type Props = NativeStackScreenProps<AddMealStackParamList, 'BarcodeScan'>;

const barcodeTypes: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];

function toManualFoodOverride(food: OpenFoodFactsFood): OpenFoodFactsFood {
  return {
    ...food,
    nutritionPer100g: null,
    isSelectable: false,
  };
}

function getNonFoodBodyKey(reason?: OpenFoodFactsFood['nonFoodReason']): string {
  switch (reason) {
    case 'cosmetic':
      return 'food.nonFoodDetected.cosmetic';
    case 'pet_food':
      return 'food.nonFoodDetected.petFood';
    case 'household':
      return 'food.nonFoodDetected.household';
    case 'medical':
      return 'food.nonFoodDetected.medical';
    case 'unknown_non_food':
    default:
      return 'food.nonFoodDetected.unknown';
  }
}

export function BarcodeScanScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { i18n, t } = useTranslation();
  const [permission, requestPermission] = useCameraPermissions();
  const [isLookingUp, setIsLookingUp] = React.useState(false);
  const [scanError, setScanError] = React.useState<string | null>(null);
  const [pendingNonFood, setPendingNonFood] = React.useState<{
    barcode: string;
    food: OpenFoodFactsFood;
  } | null>(null);

  function clearPendingNonFood() {
    setPendingNonFood(null);
    setIsLookingUp(false);
  }

  function confirmLogNonFood() {
    const nonFood = pendingNonFood;
    if (!nonFood) {
      return;
    }

    try {
      navigation.replace('FoodDetail', {
        mealType: route.params.mealType,
        productId: nonFood.barcode,
        initialFood: toManualFoodOverride(nonFood.food),
        skipLookup: true,
        autoOpenNutritionEditor: true,
      });
    } finally {
      clearPendingNonFood();
    }
  }

  async function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (isLookingUp) {
      return;
    }

    const barcode = result.data?.trim();

    if (!barcode) {
      return;
    }

    try {
      setIsLookingUp(true);
      setScanError(null);

      const food = await getByBarcode(barcode, i18n.resolvedLanguage ?? i18n.language);

      if (food?.classification === 'non_food') {
        setPendingNonFood({ barcode, food });
        return;
      }

      navigation.replace('FoodDetail', {
        mealType: route.params.mealType,
        productId: barcode,
        initialFood: food,
        skipLookup: true,
      });
    } catch {
      setScanError(t('meal.barcodeLookupFailed'));
      setIsLookingUp(false);
    }
  }

  if (!permission) {
    return (
      <Screen>
        <View style={styles.feedback}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>
            {t('common.loading')}
          </Text>
        </View>
      </Screen>
    );
  }

  if (!permission.granted) {
    return (
      <Screen>
        <View
          style={[
            styles.permissionCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.permissionTitle, { color: colors.textPrimary }]}>
            {t('meal.cameraPermissionTitle')}
          </Text>
          <Text style={[styles.permissionBody, { color: colors.textSecondary }]}>
            {t('meal.cameraPermissionBody')}
          </Text>
          <PrimaryButton
            label={t('meal.allowCamera')}
            onPress={() => {
              void requestPermission();
            }}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen noPadding>
      <>
        <View style={styles.cameraShell}>
          <CameraView
            barcodeScannerSettings={{ barcodeTypes }}
            onBarcodeScanned={isLookingUp ? undefined : handleBarcodeScanned}
            style={StyleSheet.absoluteFill}
          />

          <View style={styles.overlay}>
            <View
              style={[
                styles.banner,
                { backgroundColor: colors.background, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.bannerTitle, { color: colors.textPrimary }]}>
                {t('meal.scanTitle', { mealType: t(`meal.${route.params.mealType}`) })}
              </Text>
              <Text style={[styles.bannerBody, { color: colors.textSecondary }]}>
                {t('meal.scanSubtitle')}
              </Text>
            </View>

            <View style={styles.reticleWrap}>
              <View style={[styles.reticle, { borderColor: colors.secondary }]} />
            </View>

            <View
              style={[
                styles.banner,
                { backgroundColor: colors.background, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.bannerBody, { color: colors.textSecondary }]}>
                {isLookingUp ? t('meal.barcodeLookingUp') : (scanError ?? t('meal.scanHint'))}
              </Text>
              {scanError ? (
                <PrimaryButton
                  label={t('meal.scanAgain')}
                  onPress={() => {
                    setScanError(null);
                  }}
                />
              ) : null}
            </View>
          </View>
        </View>
        <AppConfirmDialog
          body={t(getNonFoodBodyKey(pendingNonFood?.food.nonFoodReason))}
          cancelLabel={t('food.nonFoodDetected.cancel')}
          onClose={clearPendingNonFood}
          primaryAction={{
            label: t('food.nonFoodDetected.logAnyway'),
            onPress: confirmLogNonFood,
          }}
          title={t('food.nonFoodDetected.title')}
          visible={pendingNonFood !== null}
        />
      </>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cameraShell: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: spacing.md,
    gap: spacing.lg,
  },
  banner: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  bannerTitle: {
    fontSize: 24,
    fontWeight: '800',
  },
  bannerBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  reticleWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticle: {
    width: '72%',
    aspectRatio: 1.4,
    borderWidth: 3,
    borderRadius: radius.lg,
    backgroundColor: 'transparent',
  },
  permissionCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  permissionTitle: {
    fontSize: 24,
    fontWeight: '800',
  },
  permissionBody: {
    fontSize: 15,
    lineHeight: 22,
  },
  feedback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  feedbackText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
