import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, CITIES } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Alert, CategoryIcon, Loading, useCity } from '../ui.jsx';

export default function Home() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [city, setCity] = useCity();
  const [categories, setCategories] = useState([]);
  const [slug, setSlug] = useState('electrician');
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/categories')
      .then((data) => {
        setCategories(data.categories);
        const preferred = data.categories.find((item) => item.slug === 'electrician') || data.categories[0];
        if (preferred) setSlug(preferred.slug);
      })
      .catch((err) => setError(err.message));
  }, []);

  function search(event) {
    event.preventDefault();
    navigate(`/category/${slug}`);
  }

  return (
    <>
      <section className="hero">
        <div>
          <p className="eyebrow">Flipkart jaisa marketplace, samaan nahi — karigar</p>
          <h1>Ghar baithe karigar bulayein.</h1>
          <p className="lede">
            Category chuno, location dalo. Us area ke available karigar ko notification jata hai.
            Wo aapke address par aakar service deta hai.
          </p>
          <form className="search" onSubmit={search}>
            <label>
              Category
              <select value={slug} onChange={(event) => setSlug(event.target.value)}>
                {categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
              </select>
            </label>
            <label>
              City
              <input list="cities" value={city} onChange={(event) => setCity(event.target.value)} />
              <datalist id="cities">
                {CITIES.map((name) => <option key={name} value={name} />)}
              </datalist>
            </label>
            <button className="btn primary" type="submit">Karigar dekhein</button>
          </form>
          <Alert>{error}</Alert>
        </div>
        <aside className="hero-card">
          <p className="eyebrow">Abhi Dwarka mein</p>
          <h2>Fan nahi chal raha</h2>
          <p>Electrician · aaj shaam 5 baje</p>
          <div className="ping">Suresh Kumar ko notification gayi</div>
          <div className="ping soft">Online visit fee ₹299 · ya cash baad mein</div>
        </aside>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Category chuno</h2>
          <p>{city} ke verified karigar</p>
        </div>
        {categories.length === 0 && !error && <Loading />}
        <div className="cats">
          {categories.map((category) => (
            <Link className={`cat-card tint-${category.icon}`} key={category.id} to={`/category/${category.slug}`}>
              <CategoryIcon name={category.icon} />
              <strong>{category.name}</strong>
              <span>{category.description}</span>
              <em>Visit ₹{category.visitFee}</em>
            </Link>
          ))}
        </div>
      </section>

      <section className="section steps-wrap">
        <h2>Kaise kaam karta hai</h2>
        <div className="steps">
          <article><span>1</span><h3>Category aur location</h3><p>Kaun sa karigar chahiye, city aur area likho.</p></article>
          <article><span>2</span><h3>Payment choose karo</h3><p>Booking ke time demo online payment, ya service ke baad cash.</p></article>
          <article><span>3</span><h3>Notification</h3><p>Us area ke karigar ko request milti hai. Pehla accept karne wala kaam leta hai.</p></article>
          <article><span>4</span><h3>Ghar par service</h3><p>Karigar aapke address par aata hai aur kaam complete karta hai.</p></article>
        </div>
        {user?.role === 'karigar' && <p className="notice">Aap karigar ho. Naye kaam <Link to="/karigar">dashboard</Link> par aayenge.</p>}
      </section>
    </>
  );
}
