jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

import { router } from 'expo-router';

import { openPhoto, viewerPhotos } from '../openPhoto';

describe('viewerPhotos', () => {
  it('keeps the entry order and finds the tapped photo in it', () => {
    expect(viewerPhotos('b.jpg', 'a.jpg,b.jpg,c.jpg')).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
  });

  it('shows only the tapped photo when the list leaves it out or is missing', () => {
    expect(viewerPhotos('b.jpg', 'a.jpg,c.jpg')).toEqual(['b.jpg']);
    expect(viewerPhotos('b.jpg', undefined)).toEqual(['b.jpg']);
  });

  it('drops unsafe names', () => {
    expect(viewerPhotos('a.jpg', 'a.jpg,../x.jpg')).toEqual(['a.jpg']);
    expect(viewerPhotos('../x.jpg', '../x.jpg')).toEqual([]);
  });
});

describe('openPhoto', () => {
  it('passes the others along only when there are several', () => {
    openPhoto('a.jpg', ['a.jpg']);
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/photo/[name]', params: { name: 'a.jpg' } });
    openPhoto('b.jpg', ['a.jpg', 'b.jpg']);
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/photo/[name]',
      params: { name: 'b.jpg', all: 'a.jpg,b.jpg' },
    });
  });
});
