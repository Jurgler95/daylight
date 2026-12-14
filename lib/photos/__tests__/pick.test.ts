const mockLaunch = jest.fn();
const mockGetDocument = jest.fn();
const mockRender = jest.fn();
const mockResize = jest.fn();

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: (...args: unknown[]) => mockLaunch(...args) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: (...args: unknown[]) => mockGetDocument(...args) }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => ({
      resize: (...args: unknown[]) => mockResize(...args),
      renderAsync: () => mockRender(),
    }),
  },
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    exists = false;
    moveSync() {}
    delete() {}
  },
}));
jest.mock('@/lib/lock/store', () => ({ withLockSuspended: (run: () => unknown) => run() }));
jest.mock('../fileStore', () => ({ photoFile: (name: string) => name }));

import { isUnregisteredLauncher, pickPhotos } from '../pick';

const image = (width: number, height: number) => ({ width, height, saveAsync: async () => ({ uri: 'file:///cache/out.jpg' }) });
const unregistered = new Error(
  "Call to function 'ExponentImagePicker.launchImageLibraryAsync' has been rejected.\n→ Caused by: java.lang.IllegalStateException: Attempting to launch an unregistered ActivityResultLauncher with contract m9.e@9d28e54",
);

beforeEach(() => {
  jest.clearAllMocks();
  mockRender.mockResolvedValue(image(3000, 2000));
});

describe('pickPhotos', () => {
  it('uses the photo picker and scales a large photo down', async () => {
    mockLaunch.mockResolvedValue({ canceled: false, assets: [{ uri: 'content://a', width: 3000, height: 2000 }] });
    expect(await pickPhotos(3)).toHaveLength(1);
    expect(mockGetDocument).not.toHaveBeenCalled();
    expect(mockResize).toHaveBeenCalledWith({ width: 1600 });
  });

  it('falls back to the file picker for images when the photo picker lost its registration', async () => {
    mockLaunch.mockRejectedValue(unregistered);
    mockGetDocument.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/DocumentPicker/a.jpg' }, { uri: 'file:///cache/DocumentPicker/b.jpg' }] });
    expect(await pickPhotos(1)).toHaveLength(1);
    expect(mockGetDocument).toHaveBeenCalledWith({ type: 'image/*', multiple: false, copyToCacheDirectory: true });
    // Size unknown from the file picker: measured first, then scaled like a picked photo.
    expect(mockResize).toHaveBeenCalledWith({ width: 1600 });
  });

  it('returns nothing when the file picker is cancelled, and passes any other error on', async () => {
    mockLaunch.mockRejectedValueOnce(unregistered);
    mockGetDocument.mockResolvedValue({ canceled: true, assets: null });
    expect(await pickPhotos(2)).toEqual([]);
    mockLaunch.mockRejectedValueOnce(new Error('No space left on device'));
    await expect(pickPhotos(2)).rejects.toThrow('No space left');
    expect(isUnregisteredLauncher('x')).toBe(false);
  });
});
