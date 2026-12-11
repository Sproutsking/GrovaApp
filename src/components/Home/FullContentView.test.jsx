import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import FullContentView from './FullContentView';

describe('FullContentView', () => {
  it('renders the story overlay through the document body so it stays above the sidebars', () => {
    const parent = document.createElement('div');
    parent.setAttribute('data-testid', 'story-parent');
    document.body.appendChild(parent);

    const story = {
      id: 'story-1',
      user_id: 'user-1',
      title: 'A story title',
      preview: 'A considered opening that invites readers into the complete story.',
      full_content: 'This is the full story body.',
      category: 'General',
      created_at: '2026-08-21T00:00:00.000Z',
      views: 42,
      likes: 13,
      comments_count: 5,
      profiles: {
        full_name: 'Ada Writer',
        username: 'adawriter',
        avatar_id: null,
        verified: false,
      },
      author: 'Ada Writer',
      username: 'adawriter',
      cover_image_id: null,
      unlock_cost: 0,
    };

    const onClose = jest.fn();
    render(
      <FullContentView
        story={story}
        onClose={onClose}
        currentUser={null}
      />,
      { container: parent }
    );

    const dialog = screen.getByRole('dialog', { name: story.title });
    const title = screen.getByRole('heading', { name: story.title });
    expect(parent).not.toContainElement(dialog);
    expect(dialog.querySelector('.fullscreen-header')).toContainElement(title);
    expect(screen.queryByText('A XEEVIA STORY')).not.toBeInTheDocument();
    expect(screen.queryByText(story.preview)).not.toBeInTheDocument();
    expect(screen.getByText(story.full_content)).toBeInTheDocument();
    expect(document.querySelector(".story-full-hero")).toHaveClass("no-cover");
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    document.body.removeChild(parent);
  });
});
