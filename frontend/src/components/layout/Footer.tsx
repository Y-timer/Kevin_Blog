import { apiBaseUrl } from '../../services/api';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="mt-12 border-t border-white/10 bg-[#101019] px-6 py-10">
      <div className="mx-auto flex max-w-[1232px] flex-wrap items-center justify-between gap-6">
        <Link to="/" className="gradient-text text-xl font-bold">
          KevinBlog
        </Link>
        <nav aria-label="页脚" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link to="/#articles">全部文章</Link>
          <Link to="/#categories">分类</Link>
          <Link to="/#about">关于作者</Link>
          <a href="https://github.com/Y-timer" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <a href={apiBaseUrl + '/rss.xml'}>RSS</a>
          <Link to="/terms">服务条款</Link>
          <Link to="/privacy">隐私政策</Link>
        </nav>
        <span className="text-text-secondary text-sm">© {new Date().getFullYear()} KevinBlog</span>
      </div>
    </footer>
  );
}
