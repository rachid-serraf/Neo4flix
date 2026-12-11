import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { SearchBar } from '../discovery/search-bar';
import { AuthService } from '../../core/service/auth.service';

@Component({
  selector: 'app-site-header',
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, SearchBar],
  templateUrl: './site-header.html',
  styleUrl: './site-header.scss',
})
export class SiteHeader implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly links = [
    { url: '/', label: 'Home' }, { url: '/recommendations', label: 'Recommendations' },
    { url: '/watchlist', label: 'Watchlist' }, { url: '/ratings', label: 'My Ratings' },
  ];

  ngOnInit(): void {
    this.auth.restore();
  }
}
