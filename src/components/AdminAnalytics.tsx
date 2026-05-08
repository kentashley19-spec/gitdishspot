import { useMemo, useState, useEffect } from "react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell,
  Legend
} from "recharts";
import { Restaurant, Review } from "../types";
import { TrendingUp, Star, Eye, Utensils, Tag, MessageSquare, Clock, Download, FileText } from "lucide-react";
import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle } from "docx";
import { saveAs } from "file-saver";

interface AdminAnalyticsProps {
  restaurants: Restaurant[];
}

const COLORS = ["#EA580C", "#F97316", "#FB923C", "#FDBA74", "#FFEDD5", "#7C2D12", "#9A3412"];

export default function AdminAnalytics({ restaurants }: AdminAnalyticsProps) {
  const [latestReviews, setLatestReviews] = useState<Review[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    fetch("/api/reviews/latest")
      .then(res => res.json())
      .then(data => setLatestReviews(data))
      .catch(err => console.error("Failed to fetch latest reviews:", err));
  }, []);

  const stats = useMemo(() => {
    const totalViews = restaurants.reduce((acc, r) => acc + (r.views || 0), 0);
    const totalReviews = restaurants.reduce((acc, r) => acc + (r.reviewCount || 0), 0);
    const avgRating = restaurants.length > 0
      ? (restaurants.reduce((acc, r) => acc + (r.rating || 0), 0) / restaurants.length).toFixed(1)
      : 0;

    // Top 5 by views
    const topByViews = [...restaurants]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 5)
      .map(r => ({ name: r.name, views: r.views || 0 }));

    // Top 5 by rating
    const topByRating = [...restaurants]
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 5)
      .map(r => ({ name: r.name, rating: r.rating || 0 }));

    // Category distribution
    const categoryMap: Record<string, number> = {};
    restaurants.forEach(r => {
      r.categories.forEach(cat => {
        categoryMap[cat] = (categoryMap[cat] || 0) + 1;
      });
    });
    const categoryData = Object.entries(categoryMap)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);

    return {
      totalViews,
      totalReviews,
      avgRating,
      topByViews,
      topByRating,
      categoryData
    };
  }, [restaurants]);

  const generateReport = async () => {
    setIsGenerating(true);
    try {
      const doc = new Document({
        sections: [
          {
            properties: {},
            children: [
              new Paragraph({
                text: "DishSpot Analytics Report",
                heading: HeadingLevel.TITLE,
                alignment: AlignmentType.CENTER,
              }),
              new Paragraph({
                text: `Generated on: ${new Date().toLocaleDateString()}`,
                alignment: AlignmentType.CENTER,
                spacing: { after: 400 },
              }),

              new Paragraph({
                text: "Executive Summary",
                heading: HeadingLevel.HEADING_1,
                spacing: { before: 400, after: 200 },
              }),
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Metric", bold: true })] })] }),
                      new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Value", bold: true })] })] }),
                    ],
                  }),
                  new TableRow({
                    children: [
                      new TableCell({ children: [new Paragraph("Total Establishments")] }),
                      new TableCell({ children: [new Paragraph(restaurants.length.toString())] }),
                    ],
                  }),
                  new TableRow({
                    children: [
                      new TableCell({ children: [new Paragraph("Total Views")] }),
                      new TableCell({ children: [new Paragraph(stats.totalViews.toLocaleString())] }),
                    ],
                  }),
                  new TableRow({
                    children: [
                      new TableCell({ children: [new Paragraph("Average Rating")] }),
                      new TableCell({ children: [new Paragraph(`${stats.avgRating} / 5.0`)] }),
                    ],
                  }),
                  new TableRow({
                    children: [
                      new TableCell({ children: [new Paragraph("Total Reviews")] }),
                      new TableCell({ children: [new Paragraph(stats.totalReviews.toLocaleString())] }),
                    ],
                  }),
                ],
              }),

              new Paragraph({
                text: "Top Performing Establishments",
                heading: HeadingLevel.HEADING_1,
                spacing: { before: 400, after: 200 },
              }),
              ...stats.topByViews.map((r, i) => 
                new Paragraph({
                  children: [
                    new TextRun({ text: `${i + 1}. ${r.name}`, bold: true }),
                    new TextRun({ text: ` — ${r.views.toLocaleString()} views` }),
                  ],
                  spacing: { after: 100 },
                })
              ),

              new Paragraph({
                text: "Recent Customer Feedback",
                heading: HeadingLevel.HEADING_1,
                spacing: { before: 400, after: 200 },
              }),
              ...latestReviews.map(review => 
                new Paragraph({
                  children: [
                    new TextRun({ text: `${review.restaurant_name} (${review.rating} stars): `, bold: true }),
                    new TextRun({ text: `"${review.comment}"`, italics: true }),
                    new TextRun({ text: ` — ${review.user_name}` }),
                  ],
                  spacing: { after: 200 },
                })
              ),
            ],
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      saveAs(blob, `DishSpot_Analytics_${new Date().toISOString().split('T')[0]}.docx`);
    } catch (error) {
      console.error("Report generation failed:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-12 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-black text-gray-900 uppercase tracking-tight">
            Performance <span className="text-orange-600 italic font-serif lowercase">Summary</span>
          </h2>
          <p className="text-gray-400 font-medium mt-1 uppercase text-xs tracking-widest">Growth metrics and data visualization</p>
        </div>
        <button
          onClick={generateReport}
          disabled={isGenerating}
          className="px-8 py-4 bg-gray-900 text-white rounded-[24px] font-bold shadow-xl shadow-gray-900/20 hover:bg-orange-600 transition-all flex items-center justify-center space-x-3 group disabled:opacity-50"
        >
          {isGenerating ? (
            <Clock className="w-5 h-5 animate-spin" />
          ) : (
            <FileText className="w-5 h-5 group-hover:scale-110 transition-transform" />
          )}
          <span>{isGenerating ? "Generating..." : "Download Report (DOCX)"}</span>
        </button>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="p-8 rounded-[32px] bg-white border border-orange-100 shadow-sm shadow-orange-100/50">
          <div className="w-12 h-12 bg-orange-100 rounded-2xl flex items-center justify-center text-orange-600 mb-4">
            <Eye className="w-6 h-6" />
          </div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Total Views</p>
          <h3 className="text-3xl font-black text-gray-900">{stats.totalViews.toLocaleString()}</h3>
        </div>
        
        <div className="p-8 rounded-[32px] bg-white border border-orange-100 shadow-sm shadow-orange-100/50">
          <div className="w-12 h-12 bg-yellow-100 rounded-2xl flex items-center justify-center text-yellow-600 mb-4">
            <Star className="w-6 h-6" />
          </div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Average Rating</p>
          <h3 className="text-3xl font-black text-gray-900">{stats.avgRating} <span className="text-sm font-bold text-gray-400">/ 5.0</span></h3>
        </div>

        <div className="p-8 rounded-[32px] bg-white border border-orange-100 shadow-sm shadow-orange-100/50">
          <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-600 mb-4">
            <TrendingUp className="w-6 h-6" />
          </div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Total Reviews</p>
          <h3 className="text-3xl font-black text-gray-900">{stats.totalReviews.toLocaleString()}</h3>
        </div>

        <div className="p-8 rounded-[32px] bg-white border border-orange-100 shadow-sm shadow-orange-100/50">
          <div className="w-12 h-12 bg-green-100 rounded-2xl flex items-center justify-center text-green-600 mb-4">
            <Utensils className="w-6 h-6" />
          </div>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Establishments</p>
          <h3 className="text-3xl font-black text-gray-900">{restaurants.length}</h3>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
        {/* Top Restaurants by Views */}
        <div className="p-10 rounded-[40px] bg-white border border-orange-100 shadow-sm shadow-orange-100/50">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xl font-bold text-gray-900 uppercase tracking-tight flex items-center">
              <Eye className="w-5 h-5 mr-2 text-orange-600" />
              Most Viewed <span className="text-orange-600 italic font-serif lowercase ml-2">Spots</span>
            </h3>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.topByViews} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#F1F5F9" />
                <XAxis type="number" hide />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  width={150} 
                  tick={{ fontSize: 12, fontWeight: 600, fill: '#64748B' }} 
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip 
                  cursor={{ fill: '#FFF7ED' }}
                  contentStyle={{ 
                    borderRadius: '16px', 
                    border: 'none', 
                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                    padding: '12px'
                  }}
                />
                <Bar 
                  dataKey="views" 
                  fill="#EA580C" 
                  radius={[0, 10, 10, 0]} 
                  barSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Restaurants by Rating */}
        <div className="p-10 rounded-[40px] bg-white border border-orange-100 shadow-sm shadow-orange-100/50">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xl font-bold text-gray-900 uppercase tracking-tight flex items-center">
              <Star className="w-5 h-5 mr-2 text-yellow-500" />
              Highest Rated <span className="text-orange-600 italic font-serif lowercase ml-2">Kitchens</span>
            </h3>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.topByRating} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#F1F5F9" />
                <XAxis type="number" domain={[0, 5]} hide />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  width={150} 
                  tick={{ fontSize: 12, fontWeight: 600, fill: '#64748B' }} 
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip 
                  cursor={{ fill: '#FEFCE8' }}
                  contentStyle={{ 
                    borderRadius: '16px', 
                    border: 'none', 
                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                    padding: '12px'
                  }}
                />
                <Bar 
                  dataKey="rating" 
                  fill="#EAB308" 
                  radius={[0, 10, 10, 0]} 
                  barSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Distribution */}
        <div className="p-10 rounded-[40px] bg-white border border-orange-100 shadow-sm shadow-orange-100/50">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xl font-bold text-gray-900 uppercase tracking-tight flex items-center">
              <Tag className="w-5 h-5 mr-2 text-orange-600" />
              Cuisine <span className="text-orange-600 italic font-serif lowercase ml-2">Diversity</span>
            </h3>
          </div>
          <div className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.categoryData}
                  cx="50%"
                  cy="45%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {stats.categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '16px', 
                    border: 'none', 
                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                    padding: '12px'
                  }}
                />
                <Legend 
                  verticalAlign="bottom" 
                  height={36} 
                  iconType="circle"
                  formatter={(value) => <span className="text-xs font-bold text-gray-600 uppercase tracking-widest">{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Quick Insights List */}
        <div className="p-10 rounded-[40px] bg-gray-900 text-white shadow-xl">
          <h3 className="text-xl font-bold uppercase tracking-tight mb-8">
            Data <span className="text-orange-500 italic font-serif lowercase ml-1">Insights</span>
          </h3>
          <div className="space-y-6">
            <div className="flex items-start space-x-4 p-4 rounded-3xl bg-white/5 border border-white/10">
              <div className="w-10 h-10 rounded-2xl bg-orange-500 flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <div>
                <h4 className="font-bold text-white mb-1">Fastest Growing</h4>
                <p className="text-sm text-gray-400 leading-relaxed font-medium">
                  {stats.topByViews[0]?.name} is leading with {stats.topByViews[0]?.views} views, making it the most popular spot this month.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-4 p-4 rounded-3xl bg-white/5 border border-white/10 text-white">
              <div className="w-10 h-10 rounded-2xl bg-yellow-500 flex items-center justify-center shrink-0">
                <Star className="w-5 h-5 text-white" />
              </div>
              <div>
                <h4 className="font-bold text-white mb-1">Customer Satisfaction</h4>
                <p className="text-sm text-gray-400 leading-relaxed font-medium">
                  The overall average rating is {stats.avgRating}/5.0 based on {stats.totalReviews} total reviews across all platforms.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-4 p-4 rounded-3xl bg-white/5 border border-white/10 text-white">
              <div className="w-10 h-10 rounded-2xl bg-blue-500 flex items-center justify-center shrink-0">
                <Tag className="w-5 h-5 text-white" />
              </div>
              <div>
                <h4 className="font-bold text-white mb-1">Market Saturation</h4>
                <p className="text-sm text-gray-400 leading-relaxed font-medium">
                  {stats.categoryData[0]?.name} is currently the dominant cuisine category in Roxas with {stats.categoryData[0]?.value} establishments.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Latest Reviews Section */}
        <div className="lg:col-span-2 p-10 rounded-[40px] bg-white border border-orange-100 shadow-sm shadow-orange-100/50">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xl font-bold text-gray-900 uppercase tracking-tight flex items-center">
              <MessageSquare className="w-5 h-5 mr-2 text-orange-600" />
              Recent <span className="text-orange-600 italic font-serif lowercase ml-2">Feedback</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {latestReviews.length > 0 ? (
              latestReviews.map((review) => (
                <div key={review.id} className="p-6 rounded-[32px] bg-orange-50/50 border border-orange-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-orange-600 uppercase tracking-widest">{review.restaurant_name}</span>
                    <div className="flex items-center space-x-1">
                      <Star className="w-3 h-3 text-yellow-500 fill-current" />
                      <span className="text-xs font-bold text-gray-900">{review.rating}</span>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 font-medium line-clamp-2">"{review.comment}"</p>
                  <div className="flex items-center justify-between pt-2 border-t border-orange-100 italic">
                    <span className="text-xs font-bold text-gray-400 capitalize">— {review.user_name}</span>
                    <div className="flex items-center text-[10px] text-gray-400 font-bold uppercase tracking-tighter">
                      <Clock className="w-3 h-3 mr-1" />
                      {new Date(review.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-2 py-12 text-center text-gray-400 font-medium italic">No recent reviews found.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
