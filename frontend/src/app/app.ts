import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  readonly navigation = [
    { path: '/overview', label: 'Overview', icon: '⌂' },
    { path: '/graph', label: 'Graph explorer', icon: '⬡' },
    { path: '/routes', label: 'Route explorer', icon: '⌁' },
    { path: '/live', label: 'Live trips', icon: '↯' },
    { path: '/rankings', label: 'Rankings', icon: '↗' },
  ];
}
