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
          <p className="eyebrow">A marketplace for local services, not products</p>
          <h1>Book a technician from home.</h1>
          <p className="lede">
            Choose a category and enter your location. Available technicians in the area are notified
            and visit your address to provide the service.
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
            <button className="btn primary" type="submit">Find a technician</button>
          </form>
          <Alert>{error}</Alert>
        </div>
        <aside className="hero-card">
          <p className="eyebrow">Serving Dwarka</p>
          <h2>The fan is not working</h2>
          <p>Electrician · Today at 5 PM</p>
          <div className="ping">Suresh Kumar has been notified</div>
          <div className="ping soft">₹299 visit fee online · or pay cash later</div>
        </aside>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Choose a category</h2>
          <p>Verified technicians in {city}</p>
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
        <h2>How it works</h2>
        <div className="steps">
          <article><span>1</span><h3>Choose a service and location</h3><p>Select the service you need, then enter your city and area.</p></article>
          <article><span>2</span><h3>Choose a payment method</h3><p>Pay online at booking with our demo checkout, or pay cash after the service.</p></article>
          <article><span>3</span><h3>Get matched</h3><p>Technicians in the area receive your request. The first to accept gets the job.</p></article>
          <article><span>4</span><h3>Get service at home</h3><p>Your technician visits your address and completes the work.</p></article>
        </div>
        {user?.role === 'karigar' && <p className="notice">You are a technician. New jobs will appear on your <Link to="/karigar">dashboard</Link>.</p>}
      </section>
    </>
  );
}
