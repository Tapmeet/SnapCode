import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { CapturedPhoto } from '../types';

type Props = {
  photos: CapturedPhoto[];
  onRemove: (id: string) => void;
};

export function PhotoStrip({ photos, onRemove }: Props) {
  if (photos.length === 0) {
    return <Text style={styles.empty}>No photos captured</Text>;
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.content}>
      {photos.map((photo, index) => (
        <View key={photo.id} style={styles.item}>
          <Image source={{ uri: photo.uri }} style={styles.image} />
          <View style={styles.badge}><Text style={styles.badgeText}>{index + 1}</Text></View>
          <Pressable style={styles.remove} onPress={() => onRemove(photo.id)}>
            <Text style={styles.removeText}>×</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 10, paddingVertical: 8 },
  empty: { color: '#8a8f98', paddingVertical: 14 },
  item: { width: 88, height: 66, borderRadius: 10, overflow: 'hidden', backgroundColor: '#1d2129' },
  image: { width: '100%', height: '100%' },
  badge: { position: 'absolute', left: 5, bottom: 5, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: 'white', fontSize: 11, fontWeight: '700' },
  remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center' },
  removeText: { color: 'white', fontSize: 18, lineHeight: 19 },
});
