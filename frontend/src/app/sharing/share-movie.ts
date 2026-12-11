import { Component, input } from '@angular/core';
import { MoviePreview } from '../catalog/movie-previews';
import { FilmLayout } from '../layout/film-layout';

@Component({
  selector: 'app-share-movie', imports: [FilmLayout], templateUrl: './share-movie.html', styleUrl: './share-movie.scss',
})
export class ShareMovie {
  readonly movie = input.required<MoviePreview>();
  protected readonly friends = [
    { name: 'Jules Chen', initials: 'JC' }, { name: 'Maya Reed', initials: 'MR' }, { name: 'Sam Rivera', initials: 'SR' },
  ];
}
