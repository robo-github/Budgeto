import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export async function exportCsvReport(
  filename: string,
  csvContent: string
): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return true;
    }
    return false;
  }

  const file = new File(Paths.cache, filename);
  file.write(csvContent);
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Export Budgeto CSV',
    });
    return true;
  }
  return false;
}

export async function exportPdfReport(htmlContent: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html: htmlContent });
    return true;
  }

  const { uri } = await Print.printToFileAsync({ html: htmlContent });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Export Budgeto Financial Report',
    });
    return true;
  }
  return false;
}

