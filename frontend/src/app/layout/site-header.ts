import { NgTemplateOutlet } from '@angular/common';
import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { SearchBar } from '../discovery/search-bar';

@Component({
  selector: 'app-site-header',
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, SearchBar],
  templateUrl: './site-header.html',
  styleUrl: './site-header.scss',
})
export class SiteHeader {
  protected readonly links = [
    { url: '/', label: 'Home' }, { url: '/recommendations', label: 'Recommendations' },
    { url: '/watchlist', label: 'Watchlist' }, { url: '/ratings', label: 'My Ratings' },
  ];
}
